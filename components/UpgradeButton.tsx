"use client";

import { useState } from "react";
import Link from "next/link";
import { useSparks } from "./SparksProvider";
import { SparkIcon } from "./SparksBalance";
import { trackEvent } from "@/lib/track";
import { liteEnabled } from "@/lib/lite";

/**
 * Dashboard header CTA: free users get "Upgrade to Pro" (links to the in-app
 * pricing page), Pro users get "Manage billing" (Stripe customer portal).
 */
export default function UpgradeButton() {
  const { tier, complimentaryPro } = useSparks();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [billingSetupNeeded, setBillingSetupNeeded] = useState(false);

  if (tier !== "pro" && !(tier === "lite" && !liteEnabled())) {
    return (
      <Link
        href="/dashboard/upgrade"
        onClick={() => void trackEvent("upgrade_link_click", { from: "header" })}
        className="flex items-center gap-1.5 rounded-lg border border-border px-3.5 py-2 text-sm font-semibold text-foreground-muted transition-colors hover:border-accent/50 hover:text-foreground whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <SparkIcon size={13} />
        {tier === "lite" ? "Upgrade to Pro" : liteEnabled() ? "See plans" : "Upgrade to Pro"}
      </Link>
    );
  }

  if (complimentaryPro) {
    return <span className="rounded-full border border-accent/40 bg-accent/10 px-4 py-2 text-sm font-semibold text-accent whitespace-nowrap">Pro active</span>;
  }

  const openPortal = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/portal", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (res.status === 409 && data?.code === "billing_account_missing") {
        setBillingSetupNeeded(true);
        setError(data.error);
        setBusy(false);
        return;
      }
      if (!res.ok || !data?.url) {
        throw new Error(data?.error ?? `Request failed (HTTP ${res.status}).`);
      }
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  };

  const startCheckout = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) {
        throw new Error(data?.error ?? `Checkout failed (HTTP ${res.status}).`);
      }
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start checkout.");
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        onClick={billingSetupNeeded ? startCheckout : openPortal}
        disabled={busy}
        className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface border border-border text-sm font-bold font-syne text-foreground-muted hover:border-subtle transition-colors disabled:opacity-60 whitespace-nowrap"
      >
        {busy && (
          <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
        )}
        {billingSetupNeeded ? "Set up billing" : "Manage billing"}
      </button>
      {error && <p className="text-[11px] text-red-400 max-w-[240px] text-right">{error}</p>}
    </div>
  );
}
