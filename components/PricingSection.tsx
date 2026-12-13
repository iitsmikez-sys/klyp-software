"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import FadeIn from "./FadeIn";
import { FREE_FEATURES, LITE_FEATURES, PRO_FEATURES, PRO_ONLY_FEATURES } from "@/lib/plan-features";
import { liteEnabled } from "@/lib/lite";
import { MONTHLY_PRICE_USD, YEARLY_PER_MONTH_USD, YEARLY_PRICE_USD, YEARLY_SAVE_PERCENT } from "@/lib/pricing";
import { BLACK_FRIDAY_ENDS_TEXT, BLACK_FRIDAY_LINK, BLACK_FRIDAY_PRICE_DOLLARS, blackFridayActive } from "@/lib/black-friday";

/* ─── Icons ─── */
function CheckIcon() {
  return (
    <svg
      className="flex-shrink-0 mt-0.5"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#00E5A0"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function WarnIcon() {
  return (
    <svg
      className="flex-shrink-0 mt-0.5"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#5a5a72"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <circle cx="12" cy="17" r="0.5" fill="#5a5a72" />
    </svg>
  );
}

/* ─── Types ─── */
type FeatureItem =
  | { kind: "check"; text: string }
  | { kind: "warn"; text: string }
  | { kind: "divider"; text: string };

type PriceDisplay =
  | { kind: "free" }
  | { kind: "fixed"; amount: string };

type Plan = {
  id: string;
  name: string;
  tagline: string;
  price: PriceDisplay;
  features: FeatureItem[];
  cta: { label: string; subtext?: string; href: string };
  highlighted?: boolean;
  badge?: string;
};

/* ─── Data ─── */
const oldPlans: Plan[] = [
  {
    id: "free",
    name: "FREE",
    tagline: "Free forever",
    price: { kind: "free" },
    features: FREE_FEATURES.map((f): FeatureItem => ({ kind: f.ok ? "check" : "warn", text: f.text })),
    cta: { label: "Create an account", href: "/login" },
  },
  {
    id: "pro",
    name: "PRO",
    tagline: "For streamers clipping every session",
    price: { kind: "fixed", amount: "$28" },
    features: [
      { kind: "divider", text: "Everything in Free, plus:" },
      ...PRO_FEATURES.map((f): FeatureItem => ({ kind: "check", text: f.soon ? `${f.text} (coming soon)` : f.text })),
    ],
    cta: { label: "Get Klyp Pro", subtext: "Cancel anytime", href: "/login" },
    highlighted: true,
    badge: "Most Popular",
  },
];

/** The new ladder: Lite and Pro, no Free. */
const newPlans: Plan[] = [
  {
    id: "lite",
    name: "LITE",
    tagline: "For getting your clips out",
    price: { kind: "fixed", amount: "$17" },
    features: LITE_FEATURES.map((text): FeatureItem => ({ kind: "check", text })),
    cta: { label: "Get Lite", subtext: "Cancel anytime", href: "/login" },
  },
  {
    ...oldPlans[1],
    features: [
      { kind: "divider", text: "Everything in Lite, plus:" },
      ...PRO_ONLY_FEATURES.map((text): FeatureItem => ({ kind: "check", text })),
    ],
  },
];
const plans = liteEnabled() ? newPlans : oldPlans;

/* ─── Price renderer ─── */
function Price({ p }: { p: PriceDisplay }) {
  if (p.kind === "free") {
    return (
      <div className="flex items-end gap-1.5 min-h-[3.5rem]">
        <span className="font-syne text-4xl font-bold text-foreground">$0</span>
        <span className="text-sm text-foreground-muted mb-1.5">USD/mo</span>
      </div>
    );
  }
  return (
    <div className="flex items-end gap-1.5 min-h-[3.5rem]">
      <span className="font-syne text-4xl font-bold text-accent">{p.amount}</span>
      <span className="text-sm text-foreground-muted mb-1.5">USD/mo</span>
    </div>
  );
}

/* ─── Feature row renderer ─── */
function FeatureRow({ item }: { item: FeatureItem }) {
  if (item.kind === "divider") {
    return (
      <li className="flex items-center gap-2 pt-2 pb-1">
        <div className="flex-1 h-px bg-border" />
        <span className="text-[10px] font-semibold text-foreground-muted uppercase tracking-wider whitespace-nowrap">
          {item.text}
        </span>
        <div className="flex-1 h-px bg-border" />
      </li>
    );
  }
  return (
    <li className="flex items-start gap-2.5">
      {item.kind === "check" ? <CheckIcon /> : <WarnIcon />}
      <span
        className={`text-sm leading-snug ${
          item.kind === "warn" ? "text-muted" : "text-foreground-muted"
        }`}
      >
        {item.text}
      </span>
    </li>
  );
}

/* ─── Section ─── */
/** `trial` is set only when the 4-day pass is on (PRO_TRIAL=on); with it, the monthly Pro card offers the pass. */
export default function PricingSection({ trial }: { trial?: { days: number; priceCents: number } }) {
  const [yearly, setYearly] = useState(false);
  // While the Black Friday deal runs, the monthly Pro card shows only the $14 first month (the 4-day pass is not offered on it). After the end date it is the normal card again, with "Start for $3".
  const [blackFriday, setBlackFriday] = useState(false);
  useEffect(() => { setBlackFriday(blackFridayActive()); }, []);
  return (
    <section id="pricing" className="px-4 sm:px-6 py-24 max-w-[90rem] mx-auto w-full">
      {/* Header */}
      <FadeIn>
        <div className="text-center mb-14">
          <p className="text-accent text-xs font-semibold font-syne uppercase tracking-widest mb-3">
            Pricing
          </p>
          <h2 className="font-syne text-4xl md:text-5xl font-bold text-foreground">
            Simple, honest pricing
          </h2>
          <p className="mt-4 text-foreground-muted max-w-md mx-auto text-sm">
            {liteEnabled() ? "Pick a plan and start clipping. Cancel anytime." : "Start free. Upgrade when you're ready to grow."}
          </p>
          <div className="mt-6 flex items-center justify-center gap-3 text-sm">
            <span className={yearly ? "text-foreground-muted" : "font-semibold text-foreground"}>Monthly</span>
            <button
              type="button"
              role="switch"
              aria-checked={yearly}
              aria-label="Bill yearly"
              onClick={() => setYearly((v) => !v)}
              className={`relative h-6 w-11 rounded-full border transition-colors ${yearly ? "border-accent/50 bg-accent-glow" : "border-border bg-surface-2"}`}
            >
              <span className={`absolute top-0.5 block h-4 w-4 rounded-full transition-all ${yearly ? "left-6 bg-accent" : "left-1 bg-foreground-muted"}`} />
            </button>
            <span className={yearly ? "font-semibold text-foreground" : "text-foreground-muted"}>Yearly</span>
          </div>
          <p className="mt-2 text-xs font-semibold text-accent">Save {YEARLY_SAVE_PERCENT}% with yearly billing</p>
        </div>
      </FadeIn>

      {/* Cards grid: 1 col → 2 col (md) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start max-w-3xl mx-auto">
        {plans.map((plan, i) => {
          const isHighlighted = plan.highlighted;

          return (
            <FadeIn key={plan.id} delay={i * 0.09}>
              <div
                className={`relative flex flex-col rounded-2xl border p-6 transition-all duration-200 hover:-translate-y-1 ${
                  isHighlighted
                    ? "bg-surface border-accent/50 shadow-accent-glow md:-my-4 md:py-10"
                    : "bg-surface border-border hover:border-subtle"
                }`}
              >
                {/* Most Popular badge */}
                {plan.badge && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10">
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-accent text-background text-[11px] font-bold font-syne tracking-wide whitespace-nowrap">
                      {plan.badge}
                    </span>
                  </div>
                )}

                {/* Plan header */}
                <div className="mb-5">
                  <p className={`font-syne text-xs font-bold uppercase tracking-[0.15em] mb-1 ${isHighlighted ? "text-accent" : "text-foreground-muted"}`}>
                    {plan.name}
                  </p>
                  <p className="text-xs text-foreground-muted leading-snug mb-4">{plan.tagline}</p>
                  {plan.id === "pro" && blackFriday && !yearly ? (
                    <div data-black-friday-price>
                      <div className="flex items-end gap-2 min-h-[3.5rem]">
                        <span className="font-syne text-4xl font-bold text-accent">${BLACK_FRIDAY_PRICE_DOLLARS}</span>
                        <span className="mb-1.5 text-base text-foreground-muted line-through">${MONTHLY_PRICE_USD}</span>
                        <span className="mb-1.5 text-sm text-foreground-muted">first month</span>
                      </div>
                      <p className="text-xs text-[#ffd978]">Black Friday · half off · {BLACK_FRIDAY_ENDS_TEXT}</p>
                    </div>
                  ) : plan.id === "pro" && yearly ? (
                    <div>
                      <div className="flex items-end gap-2 min-h-[3.5rem]">
                        <span className="font-syne text-4xl font-bold text-accent">${YEARLY_PER_MONTH_USD}</span>
                        <span className="mb-1.5 text-base text-foreground-muted line-through">${MONTHLY_PRICE_USD}</span>
                        <span className="mb-1.5 text-sm text-foreground-muted">USD/mo</span>
                      </div>
                      <p className="text-xs text-foreground-muted">Billed ${YEARLY_PRICE_USD} a year · Save {YEARLY_SAVE_PERCENT}%</p>
                    </div>
                  ) : (
                    <Price p={plan.price} />
                  )}
                </div>

                {/* Divider */}
                <div className="h-px bg-border mb-5" />

                {/* Features */}
                <ul className="flex flex-col gap-2.5 flex-1 mb-7">
                  {plan.features.map((item, fi) => (
                    <FeatureRow key={fi} item={item} />
                  ))}
                </ul>

                {/* CTA */}
                <div className="flex flex-col items-center gap-1.5">
                  <Link
                    href={plan.id === "pro" && blackFriday && !yearly ? BLACK_FRIDAY_LINK : plan.cta.href}
                    className={`w-full text-center py-2.5 px-4 rounded-xl text-sm font-bold font-syne transition-colors ${
                      isHighlighted
                        ? "bg-accent text-background hover:bg-accent-dim shadow-accent-glow-sm"
                        : "bg-surface-2 border border-border text-foreground hover:border-subtle"
                    }`}
                  >
                    {plan.id === "pro" && blackFriday && !yearly ? `Get Pro for $${BLACK_FRIDAY_PRICE_DOLLARS}` : plan.id === "pro" && trial && !yearly ? `Start for $${trial.priceCents / 100}` : plan.cta.label}
                  </Link>
                  {plan.id === "pro" && blackFriday && !yearly ? (
                    <p className="text-[12px] text-foreground-muted">Then ${MONTHLY_PRICE_USD}/month unless you cancel. Card required.</p>
                  ) : plan.id === "pro" && trial && !yearly ? (
                    <>
                      <p className="text-[12px] text-foreground-muted">{trial.days} days of full Pro, then ${MONTHLY_PRICE_USD}/month unless you cancel.</p>
                      <p className="text-[11px] text-subtle">Card required. The ${trial.priceCents / 100} isn't refunded.</p>
                    </>
                  ) : plan.cta.subtext ? (
                    <p className="text-[11px] text-foreground-muted">{plan.cta.subtext}</p>
                  ) : null}
                </div>
              </div>
            </FadeIn>
          );
        })}
      </div>
    </section>
  );
}
