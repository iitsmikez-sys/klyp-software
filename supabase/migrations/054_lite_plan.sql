-- Adds the Lite plan ($17, 300 Sparks every 30 days) beside Free and Pro.
-- This only lets the database hold and fill a Lite account. It does not change Free or Pro allowances and
-- no existing account changes. Safe to run again.
begin;

alter table public.profiles drop constraint if exists profiles_tier_check;
alter table public.profiles add constraint profiles_tier_check check (tier in ('free', 'lite', 'pro'));

alter table public.analysis_jobs drop constraint if exists analysis_jobs_plan_at_start_check;
do $$ begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'analysis_jobs' and column_name = 'plan_at_start') then
    alter table public.analysis_jobs add constraint analysis_jobs_plan_at_start_check
      check (plan_at_start in ('free', 'lite', 'pro'));
  end if;
end $$;

create or replace function public.tier_allowance(t text)
returns integer language sql immutable
as $$ select case t when 'pro' then 500 when 'lite' then 300 else 40 end $$;

create or replace function public.grant_tier_sparks(
  p_user_id uuid,
  p_match_customer_id text,
  p_tier text,
  p_balance integer,
  p_reset_at timestamptz,
  p_event_id text,
  p_reason text,
  p_customer_id text,
  p_subscription_id text,
  p_set_subscription boolean
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  profile_id uuid;
  previous_balance integer;
  held_packs integer;
  new_balance integer;
begin
  if p_tier is null or p_tier not in ('free', 'lite', 'pro')
     or p_balance is null or p_balance < 0 or p_reset_at is null
     or p_event_id is null or btrim(p_event_id) = ''
     or p_reason is null
     or p_reason not in ('checkout_grant', 'invoice_grant', 'subscription_deleted') then
    raise exception 'invalid Sparks grant';
  end if;
  if p_user_id is null and p_match_customer_id is null then
    raise exception 'missing profile match';
  end if;

  select id, sparks, pack_sparks into profile_id, previous_balance, held_packs
    from public.profiles
   where (p_user_id is not null and id = p_user_id)
      or (p_user_id is null and stripe_customer_id = p_match_customer_id)
   for update;
  if profile_id is null then
    raise exception 'profile not found for Sparks grant';
  end if;
  new_balance := p_balance + held_packs;

  update public.profiles
     set tier = p_tier,
         sparks = new_balance,
         sparks_reset_at = p_reset_at,
         stripe_customer_id = coalesce(p_customer_id, stripe_customer_id),
         stripe_subscription_id = case when p_set_subscription then p_subscription_id
                                       else stripe_subscription_id end
   where id = profile_id;
  insert into public.spark_transactions (user_id, delta, reason, reference, balance_after)
    values (profile_id, new_balance - previous_balance, p_reason, p_event_id, new_balance);
  return profile_id;
end $$;


revoke all on function public.grant_tier_sparks(uuid, text, text, integer, timestamptz, text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.grant_tier_sparks(uuid, text, text, integer, timestamptz, text, text, text, text, boolean)
  to service_role;

create or replace function public.set_new_r2_clip_expiry() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_tier text;
begin
  if new.archive_provider = 'r2' and new.archive_status = 'stored'
     and old.archive_status is distinct from 'stored' and new.media_expires_at is null then
    select tier into v_tier from public.profiles where id = new.user_id;
    new.media_expires_at := now() + case when v_tier in ('lite', 'pro')
      then interval '30 days' else interval '5 days' end;
  end if;
  return new;
end $$;

create or replace function public.extend_r2_clip_expiry_on_upgrade() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.tier = 'free' and new.tier in ('lite', 'pro') then
    update public.clips set media_expires_at = greatest(media_expires_at, now() + interval '30 days')
      where user_id = new.id and archive_provider = 'r2'
        and archive_status = 'stored' and media_expires_at is not null;
  end if;
  return null;
end $$;

commit;
