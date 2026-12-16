"use client";

import { useEffect, useState } from "react";
import { trackEvent } from "@/lib/track";
import { LITE_FEATURES, PRO_ONLY_FEATURES } from "@/lib/plan-features";

/**
 * "Pick a plan": what someone without a plan sees on the dashboard and the upgrade page once Free is gone. A Lite member
 * sees the same two cards with Lite marked as theirs and a button to move up to Pro.
 */
export default function PlanChooser({ current }: { current: "free" | "lite" }) {
  const [trial, setTrial] = useState<{ days: number; priceCents: number } | null>(null);
  const [busy, setBusy] = useState<"lite" | "pro" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (current !== "free") return;
    fetch("/api/stripe/checkout").then((r) => r.json()).then((d) => {
      if (typeof d?.trial?.days === "number" && typeof d?.trial?.price_cents === "number") setTrial({ days: d.trial.days, priceCents: d.trial.price_cents });
    }).catch(() => {});
  }, [current]);

  const choose = async (plan: "lite" | "pro") => {
    if (busy) return;
    setBusy(plan);
    setError(null);
    const moveUp = current === "lite";
    void trackEvent("upgrade_click", { interval: "month", plan });
    try {
      const res = await fetch(moveUp ? "/api/stripe/switch-plan" : "/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(moveUp ? { to: "pro" } : { interval: "month", plan }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !(moveUp ? data?.ok : data?.url)) throw new Error(data?.error ?? "Something went wrong. Try again.");
      if (moveUp) window.location.href = "/dashboard?upgraded=1";
      else {
        void trackEvent("checkout_started", { interval: "month", plan });
        window.location.href = data.url;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setBusy(null);
    }
  };

  const card = (plan: "lite" | "pro") => {
    const pro = plan === "pro";
    const mine = current === plan;
    const label = mine ? "Your plan" : current === "lite" ? "Move up to Pro" : pro && trial ? `Start for $${trial.priceCents / 100}` : pro ? "Get Pro" : "Get Lite";
    return (
      <div className={`flex flex-col rounded-2xl border bg-surface p-5 ${pro ? "border-accent/50 shadow-accent-glow" : "border-border"}`}>
        <p className={`font-syne text-xs font-bold uppercase tracking-[0.15em] ${pro ? "text-accent" : "text-foreground-muted"}`}>{pro ? "Pro" : "Lite"}</p>
        <p className="mt-1 mb-4">
          <span className={`font-syne text-3xl font-bold ${pro ? "text-accent" : "text-foreground"}`}>{pro ? "$28" : "$17"}</span>
          <span className="text-sm text-foreground-muted"> / month</span>
        </p>
        <ul className="mb-5 flex flex-1 flex-col gap-1.5 text-sm text-foreground-muted">
          {pro && <li className="text-xs uppercase tracking-wider">Everything in Lite, plus:</li>}
          {(pro ? PRO_ONLY_FEATURES : LITE_FEATURES).map((text) => (
            <li key={text} className="flex gap-2"><span className="text-accent" aria-hidden>✓</span>{text}</li>
          ))}
        </ul>
        <button
          type="button"
          data-choose-plan={plan}
          disabled={mine || busy !== null}
          onClick={() => void choose(plan)}
          className={`w-full rounded-xl py-2.5 text-sm font-bold font-syne transition-colors disabled:opacity-60 ${pro ? "bg-accent text-background hover:bg-accent-dim" : "border border-border bg-surface-2 text-foreground hover:border-subtle"}`}
        >
          {busy === plan ? "One moment…" : label}
        </button>
        <p className="mt-1.5 text-center text-[11px] text-foreground-muted">
          {pro && trial && current === "free" ? `${trial.days} days, then $28/month unless you cancel` : "Cancel anytime"}
        </p>
      </div>
    );
  };

  return (
    <section data-plan-chooser className="mx-auto w-full max-w-2xl">
      <h2 className="mb-1 text-center font-syne text-xl font-bold text-foreground">{current === "lite" ? "Your Klyp plan" : "Pick a plan to start clipping"}</h2>
      <p className="mb-4 text-center text-sm text-foreground-muted">
        {current === "lite" ? "Move up any time. You pay the difference and a new month starts." : "Your Sparks arrive as soon as you pay."}
      </p>
      {error && <p role="alert" className="mb-3 text-center text-sm text-red-400">{error}</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{card("lite")}{card("pro")}</div>
    </section>
  );
}
