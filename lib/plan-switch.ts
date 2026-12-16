/**
 * Moving between Lite and Pro on the same subscription.
 *
 * Up (Lite to Pro) happens now: a new billing month starts, Stripe charges $28 minus what is left of the Lite month,
 * and the webhook grants Pro when that invoice is paid. If the card fails, nothing changes.
 * Down (Pro to Lite) happens at the next renewal: no charge and no refund now, and Pro stays until then.
 */
import { LITE_PRICE_CENTS, tierForSubscription } from "./lite.ts";

const PRO_CENTS = 2800;

type Item = { id: string; price: { id?: string; unit_amount?: number | null; product: string | { id: string }; recurring?: { interval?: string } | null } };
export type SwitchStripe = {
  subscriptions: {
    retrieve(id: string): Promise<{ status: string; pause_collection?: unknown; items: { data: Item[] } }>;
    update(id: string, params: Record<string, unknown>): Promise<unknown>;
  };
};
export type SwitchResult = { status: number; body: { ok?: true; when?: "now" | "renewal"; error?: string } };

const refuse = (error: string): SwitchResult => ({ status: 409, body: { error } });

export async function switchPlan(stripe: SwitchStripe, ctx: { userId: string; subscriptionId: string }, to: "lite" | "pro"): Promise<SwitchResult> {
  const sub = await stripe.subscriptions.retrieve(ctx.subscriptionId);
  const item = sub.items.data[0];
  if (!item || sub.status !== "active" || sub.pause_collection) {
    return refuse("Your plan can be changed once your subscription is active (not during the 4-day pass, a pause, or a failed payment).");
  }
  if (item.price.recurring?.interval !== "month") return refuse("Yearly plans can't be switched here. Contact support.");
  if (tierForSubscription(sub) === to) return refuse(`You're already set to ${to === "lite" ? "Lite" : "Pro"}.`);

  const up = to === "pro";
  const product = typeof item.price.product === "string" ? item.price.product : item.price.product.id;
  await stripe.subscriptions.update(ctx.subscriptionId, {
    items: [{ id: item.id, price_data: { currency: "usd", product, unit_amount: up ? PRO_CENTS : LITE_PRICE_CENTS, recurring: { interval: "month" } } }],
    ...(up
      ? { billing_cycle_anchor: "now", proration_behavior: "always_invoice", payment_behavior: "error_if_incomplete" }
      : { proration_behavior: "none" }),
    metadata: { user_id: ctx.userId, plan: to, plan_change: up ? "upgrade" : "downgrade" },
  });
  return { status: 200, body: { ok: true, when: up ? "now" : "renewal" } };
}
