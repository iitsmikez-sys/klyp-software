-- The new plans: there is no Free any more. Lite gets 300 Sparks, Pro 800, and an account without a plan gets none.
-- Unused free Sparks are taken away (bought Sparks are never touched). What each account held is kept in
-- sparks_before_no_free, so it can be given back. Run after 054. Safe to run again.
begin;

create or replace function public.tier_allowance(t text)
returns integer language sql immutable
as $$ select case t when 'pro' then 800 when 'lite' then 300 else 0 end $$;

alter table public.profiles alter column sparks set default 0;

create table if not exists public.sparks_before_no_free (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  sparks integer not null,
  saved_at timestamptz not null default now()
);
-- No policies: only the service role can read it.
alter table public.sparks_before_no_free enable row level security;

insert into public.sparks_before_no_free (user_id, sparks)
  select id, sparks from public.profiles
   where tier = 'free' and stripe_subscription_id is null and sparks > pack_sparks
  on conflict (user_id) do nothing;

insert into public.spark_transactions (user_id, delta, reason, reference, balance_after)
  select id, pack_sparks - sparks, 'free_plan_ended', 'migration_055', pack_sparks
    from public.profiles
   where tier = 'free' and stripe_subscription_id is null and sparks > pack_sparks;

update public.profiles set sparks = pack_sparks
 where tier = 'free' and stripe_subscription_id is null and sparks > pack_sparks;

commit;
