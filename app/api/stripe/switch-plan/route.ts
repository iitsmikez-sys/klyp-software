/** POST /api/stripe/switch-plan {to: "lite" | "pro"} — rules live in lib/plan-switch.ts; this only authenticates. */
import { NextRequest, NextResponse } from "next/server";
import { getProfile } from "@/lib/profile";
import { getStripe } from "@/lib/stripe";
import { liteEnabled } from "@/lib/lite";
import { switchPlan, type SwitchStripe } from "@/lib/plan-switch";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!liteEnabled()) return NextResponse.json({ error: "Not available." }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { to?: unknown };
  if (body.to !== "lite" && body.to !== "pro") return NextResponse.json({ error: "Choose Lite or Pro." }, { status: 400 });
  try {
    const profile = await getProfile();
    if (!profile) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (profile.tier === "free" || !profile.stripe_subscription_id) {
      return NextResponse.json({ error: "There is no paid subscription on this account." }, { status: 409 });
    }
    const result = await switchPlan(getStripe() as unknown as SwitchStripe, { userId: profile.id, subscriptionId: profile.stripe_subscription_id }, body.to);
    return NextResponse.json(result.body, { status: result.status });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not change the plan." }, { status: 500 });
  }
}
