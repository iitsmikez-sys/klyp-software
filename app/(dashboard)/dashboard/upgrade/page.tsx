"use client";

import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/track";
import { useSparks } from "@/components/SparksProvider";
import { SparkIcon } from "@/components/SparksBalance";
import { SPARKS_ALLOWANCE } from "@/lib/tier";
import { FREE_FEATURES, PRO_FEATURES } from "@/lib/plan-features";
import { ProDiamond } from "@/components/ProDiamond";
import CancelFlow from "@/components/CancelFlow";
import PlanChooser from "@/components/PlanChooser";
import { liteEnabled } from "@/lib/lite";
import { DEFAULT_PACK_ID, SPARK_PACKS, packById } from "@/lib/spark-packs";
import { MONTHLY_PRICE_USD, YEARLY_PER_MONTH_USD, YEARLY_PRICE_USD, YEARLY_SAVE_PERCENT } from "@/lib/pricing";

function Check() {
  return (
    <svg className="flex-shrink-0 mt-0.5" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#00E5A0" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function Soon() {
  return (
    <svg className="flex-shrink-0 mt-0.5" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#7a7a92" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15 14" />
    </svg>
  );
}

function Warn() {
  return (
    <svg className="flex-shrink-0 mt-0.5" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#5a5a72" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <circle cx="12" cy="17" r="0.5" fill="#5a5a72" />
    </svg>
  );
}

/** Colored circles beside the sign-up count: pure CSS, no images. */
function AvatarStack() {
  const colors = ["#8b5cf6", "#00E5A0", "#f59e0b", "#38bdf8"];
  return (
    <span className="inline-flex items-center mr-2 align-middle">
      {colors.map((c, i) => (
        <span
          key={c}
          className="w-5 h-5 rounded-full border-2 border-surface inline-block"
          style={{ backgroundColor: c, marginLeft: i === 0 ? 0 : -7, opacity: 0.9 }}
        />
      ))}
    </span>
  );
}

/** Hover style shared by every feature row. */
const FEATURE_ROW =
  "flex items-start gap-2.5 rounded-lg -mx-2 px-2 py-1 transition-colors hover:bg-surface-2";

export default function UpgradePage() {
  const { tier, balance, complimentaryPro } = useSparks();
  const isPro = tier === "pro";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [billingSetupNeeded, setBillingSetupNeeded] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [yearly, setYearly] = useState(true);
  const [packId, setPackId] = useState<string>(DEFAULT_PACK_ID);
  const [packBusy, setPackBusy] = useState(false);
  const [waitedTooLong, setWaitedTooLong] = useState(false);
  // The offer (4-day pass or first month) is looked up before the page shows a price, so nobody sees $276 a year for a moment and then the $3 pass.
  const [offerReady, setOfferReady] = useState(false);
  // Why they came: the pop-up they clicked sets ?need=long (video too long) or ?need=sparks (out of Sparks); no value keeps the general headline.
  const [need, setNeed] = useState<"long" | "sparks" | "live" | "unlock" | null>(null);
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("need");
    setNeed(value === "long" || value === "sparks" || value === "live" || value === "unlock" ? value : null);
  }, []);
  // Monthly Pro members can switch to the yearly plan: null = not offered (or still checking).
  const [yearlyOffer, setYearlyOffer] = useState<"offer" | "confirm" | "working" | "done" | null>(null);
  const [yearlyNote, setYearlyNote] = useState<string | null>(null);
  useEffect(() => {
    if (tier !== "pro" || complimentaryPro) return;
    let active = true;
    fetch("/api/stripe/switch-yearly").then((r) => r.json()).then((d) => { if (active && d?.eligible) setYearlyOffer("offer"); }).catch(() => {});
    return () => { active = false; };
  }, [tier, complimentaryPro]);
  useEffect(() => { const t = setTimeout(() => setWaitedTooLong(true), 4000); return () => clearTimeout(t); }, []);
  // New people can pay $17 for the first month; the server decides who qualifies. Open on the monthly view so they see it.
  const [firstMonthCents, setFirstMonthCents] = useState<number | null>(null);
  // The 4-day pass (only when the server offers it to this person; ad-link visitors get the $17 first month instead).
  const [trial, setTrial] = useState<{ days: number; sparks: number; priceCents: number } | null>(null);
  const [promoHint, setPromoHint] = useState(false);
  useEffect(() => {
    if (isPro) return;
    let cancelled = false;
    fetch("/api/stripe/checkout").then((r) => r.json()).then((d) => {
      if (!cancelled && d?.promo_code_field === true) setPromoHint(true);
      if (!cancelled && typeof d?.trial?.days === "number" && typeof d?.trial?.sparks === "number" && typeof d?.trial?.price_cents === "number") {
        setTrial({ days: d.trial.days, sparks: d.trial.sparks, priceCents: d.trial.price_cents });
        setYearly(false);
        return;
      }
      if (cancelled || typeof d?.first_month?.price_cents !== "number") return;
      setFirstMonthCents(d.first_month.price_cents);
      setYearly(false);
    }).catch(() => {}).finally(() => { if (!cancelled) setOfferReady(true); });
    return () => { cancelled = true; };
  }, [isPro]);

  // One 'upgrade_view' per visit, once the account has loaded and only for people who are not already Pro.
  const viewTracked = useRef(false);
  useEffect(() => {
    if (viewTracked.current || balance === null || isPro) return;
    viewTracked.current = true;
    void trackEvent("upgrade_view", { need: new URLSearchParams(window.location.search).get("need") ?? "none" });
  }, [balance, isPro]);

  const allowance = SPARKS_ALLOWANCE[tier];
  const used = balance !== null ? Math.min(allowance, Math.max(0, allowance - balance)) : 0;
  const usedPct = allowance > 0 ? Math.round((used / allowance) * 100) : 0;

  const startCheckout = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const interval = yearly ? "year" : "month";
    void trackEvent("upgrade_click", { interval, first_month: firstMonthCents !== null, trial: trial !== null && !yearly });
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interval }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) {
        throw new Error(data?.error ?? `Checkout failed (HTTP ${res.status}).`);
      }
      void trackEvent("checkout_started", { interval });
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed.");
      setBusy(false);
    }
  };

  const switchToYearly = async () => {
    setYearlyOffer("working");
    setYearlyNote(null);
    try {
      const res = await fetch("/api/stripe/switch-yearly", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? `Could not switch plans (HTTP ${res.status}).`);
      setYearlyOffer("done");
    } catch (err) {
      setYearlyNote(err instanceof Error ? err.message : "Could not switch plans.");
      setYearlyOffer("confirm");
    }
  };

  const buyPack = async () => {
    if (packBusy) return;
    setPackBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/packs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pack: packId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) throw new Error(data?.error ?? `Checkout failed (HTTP ${res.status}).`);
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed.");
      setPackBusy(false);
    }
  };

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
      setError(err instanceof Error ? err.message : "Failed to open billing portal.");
      setBusy(false);
    }
  };

  // Until the plan has loaded, show nothing: the page would otherwise flash the Free view to a Pro member.
  if ((balance === null || (!isPro && !offerReady)) && !waitedTooLong) return <div className="min-h-[60vh]" aria-busy="true" />;

  // With the new plans, anyone below Pro picks between Lite and Pro here; there is no Free card.
  if (liteEnabled() && !isPro) return <div className="p-8 animate-fade-in"><PlanChooser current={tier === "lite" ? "lite" : "free"} /></div>;

  const headline = need === "long" ? "Your video is too long for Free" : need === "sparks" ? "You're out of Sparks" : need === "live" ? "Get clips the moment your stream ends" : need === "unlock" ? "Unlock all your clips" : "Go Pro. Lose the watermark.";
  const subline = need === "long" ? "Free clips the best hour of a video. Pro handles up to 8 hours." : need === "sparks" ? `Pro gives you ${SPARKS_ALLOWANCE.pro} Sparks every month.` : need === "live" ? "Connect Twitch once. Pro clips every stream automatically when it ends." : need === "unlock" ? "The $3 pass unlocks every clip Klyp found in your video, with no extra Sparks." : "More Sparks, clean exports, and every tool Klyp has — one flat price.";
  const KEY_FEATURE = /Sparks every|No watermark|Longer videos|Raw exports|Automatic clipping/;
  const proFeatures = isPro || showAllFeatures ? PRO_FEATURES : PRO_FEATURES.filter((f) => KEY_FEATURE.test(f.text));

  return (
    <div className="relative p-8 max-w-4xl mx-auto animate-fade-in pricing-grid-bg">
      <header className="relative mb-10 text-center">
        <p className="text-accent text-xs font-semibold font-syne uppercase tracking-widest mb-2">
          Pricing
        </p>
        <h1 className="font-syne text-3xl md:text-4xl font-bold text-foreground">
          {headline}
        </h1>
        <p className="text-foreground-muted mt-2 text-sm max-w-md mx-auto">
          {subline}
        </p>
      </header>

      {error && (
        <div className="relative mb-6 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-400 text-center">
          {error}
        </div>
      )}

      <div className="relative grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
        {/* Free (not offered once the new plans are on) */}
        {!liteEnabled() && <div className="lift flex flex-col rounded-2xl border border-border bg-surface p-7 shadow-[0_16px_48px_-12px_rgba(0,0,0,0.6)]">
          <p className="font-syne text-xs font-bold uppercase tracking-[0.15em] text-foreground-muted mb-1">
            Free
          </p>
          <p className="text-xs text-foreground-muted mb-2">Perfect for trying Klyp</p>
          <div className="flex items-end gap-1.5 mb-5">
            <span className="font-syne text-4xl font-bold text-foreground">$0</span>
            <span className="text-sm text-foreground-muted mb-1.5">forever</span>
          </div>
          <div className="h-px bg-border mb-5" />
          <ul className="flex flex-col gap-2 flex-1 mb-7">
            {FREE_FEATURES.map((f) => (
              <li key={f.text} className={FEATURE_ROW}>
                {f.ok ? <Check /> : <Warn />}
                <span className={`text-sm leading-snug ${f.ok ? "text-foreground-muted" : "text-subtle"}`}>
                  {f.text}
                </span>
              </li>
            ))}
          </ul>

          <div
            className={`w-full text-center py-2.5 rounded-xl text-sm font-bold font-syne border ${
              !isPro
                ? "border-accent/40 text-accent bg-accent-glow"
                : "border-border text-foreground-muted"
            }`}
          >
            {!isPro ? "Your current plan" : "Included with Pro"}
          </div>
        </div>}

        {/* Pro */}
        <div className="lift relative flex flex-col rounded-2xl border border-accent/50 bg-surface p-7 shadow-[0_16px_48px_-12px_rgba(0,0,0,0.7),0_0_24px_rgba(0,229,160,0.15)]">
          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-accent text-background text-[11px] font-bold font-syne tracking-wide whitespace-nowrap">
              <SparkIcon size={11} />
              {isPro ? "Your plan" : "Most popular"}
            </span>
          </div>

          <p className="font-syne text-xs font-bold uppercase tracking-[0.15em] text-accent mb-1">
            Pro
          </p>
          {!isPro && (
            <div className="mb-3 flex items-center gap-3 text-xs">
              <span className={yearly ? "text-foreground-muted" : "font-semibold text-foreground"}>Monthly</span>
              <button
                type="button"
                role="switch"
                aria-checked={yearly}
                aria-label="Bill yearly"
                onClick={() => setYearly((v) => !v)}
                className={`relative h-5 w-9 rounded-full border transition-colors ${yearly ? "border-accent/50 bg-accent-glow" : "border-border bg-surface-2"}`}
              >
                <span className={`absolute top-0.5 block h-3.5 w-3.5 rounded-full transition-all ${yearly ? "left-4 bg-accent" : "left-0.5 bg-foreground-muted"}`} />
              </button>
              <span className={yearly ? "font-semibold text-foreground" : "text-foreground-muted"}>Yearly</span>
              <span className="font-semibold text-accent">Save {YEARLY_SAVE_PERCENT}%</span>
            </div>
          )}
          {!isPro && yearly ? (
            <div className="mb-3">
              <div className="flex items-end gap-2">
                <span className="font-syne text-4xl font-bold text-accent">${YEARLY_PER_MONTH_USD}</span>
                <span className="mb-1.5 text-base text-foreground-muted line-through">${MONTHLY_PRICE_USD}</span>
                <span className="mb-1.5 text-sm text-foreground-muted">USD/mo</span>
              </div>
              <p className="text-xs text-foreground-muted">Billed ${YEARLY_PRICE_USD} a year</p>
            </div>
          ) : !isPro && trial ? (
            <div className="mb-3">
              <div className="flex items-end gap-2">
                <span className="font-syne text-4xl font-bold text-accent">${trial.priceCents / 100}</span>
                <span className="mb-1.5 text-sm text-foreground-muted">for {trial.days} days of Pro</span>
              </div>
            </div>
          ) : !isPro && firstMonthCents !== null ? (
            <div className="mb-3">
              <div className="flex items-end gap-2">
                <span className="mb-1.5 text-xl text-foreground-muted line-through">${MONTHLY_PRICE_USD}</span>
                <span className="font-syne text-4xl font-bold text-accent">${firstMonthCents / 100}</span>
                <span className="mb-1.5 text-sm text-foreground-muted">USD first month</span>
              </div>
              <p className="text-xs text-foreground-muted">Then ${MONTHLY_PRICE_USD}/mo. Cancel anytime.</p>
            </div>
          ) : (
            <div className="flex items-end gap-1.5 mb-3">
              <span className="font-syne text-4xl font-bold text-accent">${MONTHLY_PRICE_USD}</span>
              <span className="text-sm text-foreground-muted mb-1.5">USD/mo</span>
            </div>
          )}
          {!isPro && !yearly && promoHint && firstMonthCents === null && (
            <p className="-mt-1 mb-3 text-xs text-foreground-muted">Have a promo code? Enter it at checkout.</p>
          )}

                    <button
            onClick={complimentaryPro ? undefined : isPro && !billingSetupNeeded ? openPortal : startCheckout}
            disabled={busy || complimentaryPro}
            className={`mb-1 w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-accent text-background text-sm font-bold font-syne hover:bg-accent-dim transition-colors shadow-accent-glow-sm disabled:opacity-60 ${
              !isPro && !busy ? "pulse-glow" : ""
            }`}
          >
            {busy && (
              <span className="w-3.5 h-3.5 rounded-full border-2 border-background border-t-transparent animate-spin" />
            )}
            {complimentaryPro ? "Complimentary Pro active" : billingSetupNeeded ? "Set up billing" : isPro ? "Manage billing" : !yearly && trial ? `Start for $${trial.priceCents / 100}` : !yearly && firstMonthCents !== null ? `Get Pro for $${firstMonthCents / 100}` : "Upgrade to Pro"}
          </button>

          {yearlyOffer && (
            <div className="mt-3 rounded-xl border border-border bg-surface-2 p-3 text-center">
              {yearlyOffer === "done" ? (
                <p role="status" className="text-xs text-foreground">You're on the yearly plan now. Thanks!</p>
              ) : (
                <>
                  <p className="text-xs font-semibold text-foreground">Switch to yearly: $276/yr, save 18%</p>
                  {yearlyOffer === "offer" ? (
                    <button type="button" onClick={() => setYearlyOffer("confirm")}
                      className="mt-1.5 text-xs font-semibold text-accent hover:underline">See how it works</button>
                  ) : (
                    <>
                      <p className="mt-1 text-[11px] leading-snug text-foreground-muted">
                        You're charged $276 today, minus credit for the unused part of this month. Your Sparks stay as they are and you keep getting 500 every month.
                      </p>
                      {yearlyNote && <p role="alert" className="mt-1 text-[11px] text-red-400">{yearlyNote}</p>}
                      <div className="mt-2 flex justify-center gap-3">
                        <button type="button" onClick={() => void switchToYearly()} disabled={yearlyOffer === "working"}
                          className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-background hover:bg-accent-dim disabled:opacity-60">
                          {yearlyOffer === "working" ? "Switching…" : "Switch to yearly"}
                        </button>
                        <button type="button" onClick={() => { setYearlyOffer("offer"); setYearlyNote(null); }} disabled={yearlyOffer === "working"}
                          className="text-xs text-foreground-muted hover:text-foreground">Not now</button>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {isPro && !complimentaryPro && !billingSetupNeeded && (
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="mt-2 w-full py-1 text-center text-[11px] text-foreground-muted underline-offset-2 hover:text-foreground hover:underline"
            >
              Cancel subscription
            </button>
          )}

          {!isPro && !yearly && trial && (
            <p className="mb-4 mt-1 text-center text-[11px] leading-snug text-foreground-muted">{trial.days} days of full Pro, then ${MONTHLY_PRICE_USD}/month unless you cancel. {trial.sparks} Sparks during the {trial.days} days, 500 once the month starts. Card required. The ${trial.priceCents / 100} isn't refunded. Cancel any time from this page.</p>
          )}

          <div className="h-px bg-border mb-5" />
          <ul className="flex flex-col gap-2 flex-1 mb-4">
            {proFeatures.map(({ text, pro, soon }) => (
              <li key={text} className={FEATURE_ROW}>
                {soon ? <Soon /> : pro ? <ProDiamond size={15} className="mt-0.5 flex-shrink-0" /> : <Check />}
                <span className="text-sm leading-snug text-foreground-muted">
                  {text}
                  {soon && <span className="ml-2 inline-block rounded-full border border-accent/40 bg-accent-glow px-2 py-px align-middle text-[10px] font-semibold text-accent">Coming soon</span>}
                </span>
              </li>
            ))}
          </ul>

          {!isPro && proFeatures.length < PRO_FEATURES.length && (
            <button type="button" onClick={() => setShowAllFeatures(true)} className="mb-5 self-start text-xs font-semibold text-accent hover:underline">See everything in Pro</button>
          )}

          {/* Social proof */}
          <p className="text-center text-[11px] text-foreground-muted mt-3">
            <AvatarStack />
            Join <span className="text-foreground font-semibold">100+ streamers</span> clipping with Klyp
          </p>
          {!isPro && (
            <p className="text-center text-[11px] text-subtle mt-1">
              Cancel anytime from this page.
            </p>
          )}
        </div>
      </div>

      {/* Spark packs: one-time top-ups for any plan */}
      <section id="packs" className="relative mx-auto mt-8 max-w-4xl rounded-2xl border border-border bg-surface p-5">
        <h2 className="font-syne text-base font-bold text-foreground">Need more Sparks?</h2>
        <p className="mt-0.5 text-xs text-foreground-muted">Add a pack to any plan. Bought Sparks never expire.</p>
        <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Spark pack">
          {SPARK_PACKS.map((pack) => (
            <button
              key={pack.id}
              type="button"
              role="radio"
              aria-checked={packId === pack.id}
              onClick={() => setPackId(pack.id)}
              className={`rounded-xl border px-2 py-3 text-center transition-colors ${
                packId === pack.id ? "border-accent/60 bg-accent/10" : "border-border bg-surface-2 hover:border-subtle"}`}
            >
              <span className="block text-xs text-foreground-muted">{pack.sparks} Sparks</span>
              <span className="mt-0.5 block font-syne text-xl font-bold text-foreground">${pack.cents / 100}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void buyPack()}
          disabled={packBusy}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-bold font-syne text-background transition-colors hover:bg-accent-dim disabled:opacity-60"
        >
          {packBusy && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-background border-t-transparent" />}
          Buy {packById(packId)?.sparks} Sparks for ${(packById(packId)?.cents ?? 0) / 100}
        </button>
      </section>

      {cancelOpen && <CancelFlow onClose={() => setCancelOpen(false)} />}

      {/* Sparks meter — used vs total this cycle */}
      {balance !== null && (
        <div className="relative max-w-sm mx-auto mt-10">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-bold font-syne uppercase tracking-wider text-foreground-muted">
              Sparks this cycle
            </span>
            <span className="text-xs text-foreground-muted">
              <span className="font-syne font-bold text-accent">{used}</span> / {allowance} ⚡ used
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-surface-2 border border-border overflow-hidden">
            <div
              className="h-full rounded-full bg-accent transition-all duration-500"
              style={{ width: `${usedPct}%` }}
            />
          </div>
          {!isPro && (
            <p className="text-center text-[11px] text-foreground-muted mt-2">
              Pro refills you to {SPARKS_ALLOWANCE.pro} ⚡ instantly.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
