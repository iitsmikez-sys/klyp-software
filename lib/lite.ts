/** The Lite plan's price, its on switch, and how a Stripe subscription is told apart from Pro. */
export const LITE_PRICE_CENTS = 1700;

/**
 * The switch for the new plans (Lite and Pro, no Free). While off, the code can be deployed and nothing changes.
 * It is a NEXT_PUBLIC_ variable so pages see it too: set NEXT_PUBLIC_KLYP_LITE=on on the website AND the processing service.
 */
export const liteEnabled = (env: Record<string, string | undefined> = { NEXT_PUBLIC_KLYP_LITE: process.env.NEXT_PUBLIC_KLYP_LITE }): boolean =>
  (env.NEXT_PUBLIC_KLYP_LITE ?? "").trim().toLowerCase() === "on";

type PricedSubscription = { items?: { data?: Array<{ price?: unknown }> } };

/**
 * Which plan a subscription pays for, read from the price on it (not from metadata, which can be stale after a
 * switch). Anything that is not the Lite price is Pro, as every subscription was before Lite existed.
 */
export function tierForSubscription(sub: PricedSubscription, env: Record<string, string | undefined> = process.env): "lite" | "pro" {
  const price = sub.items?.data?.[0]?.price as { id?: string; unit_amount?: number | null } | undefined;
  if (!price) return "pro";
  return price.unit_amount === LITE_PRICE_CENTS || (!!env.STRIPE_PRICE_LITE && price.id === env.STRIPE_PRICE_LITE) ? "lite" : "pro";
}
