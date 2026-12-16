/** User tiers. Tier lives on the Supabase `profiles` row — see lib/profile.ts. */
export type Tier = "free" | "lite" | "pro";

/** Sparks allowance per 30-day cycle. Keep in sync with the latest
 *  tier_allowance() migration. */
export const SPARKS_ALLOWANCE: Record<Tier, number> = {
  // No Free plan with the new plans: an account without a plan holds no monthly Sparks.
  free: process.env.NEXT_PUBLIC_KLYP_LITE === "on" ? 0 : 40,
  lite: 300,
  // 800 with the new plans (lib/lite.ts); the database's tier_allowance() is changed at the same time.
  pro: process.env.NEXT_PUBLIC_KLYP_LITE === "on" ? 800 : 500,
};

export type Profile = {
  id: string;
  tier: Tier;
  sparks: number;
  sparks_reset_at: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  /** How a paying Pro subscriber is billed; absent or "month" for everyone else. */
  billing_interval?: "month" | "year";
  /** The part of the Sparks balance that was bought in packs: spent last, never wiped by a reset. */
  pack_sparks?: number;
  /** Server-managed Auth metadata; never derived from user_metadata. */
  complimentary_pro?: boolean;
  vertical_layout?: import("./vertical-layout").VerticalLayoutV1 | null;
};

/** Lite is only ever bought: the tier flag needs a real subscription behind it. */
export function hasLiteAccess(profile: Pick<Profile, "tier" | "stripe_subscription_id">): boolean {
  return profile.tier === "lite" && !!profile.stripe_subscription_id;
}

export function hasProAccess(profile: Pick<Profile, "tier" | "stripe_subscription_id" | "complimentary_pro">): boolean {
  return profile.tier === "pro" && (!!profile.stripe_subscription_id || profile.complimentary_pro === true);
}
