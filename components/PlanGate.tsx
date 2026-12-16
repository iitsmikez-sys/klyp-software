"use client";

import PlanChooser from "./PlanChooser";
import { useSparks } from "./SparksProvider";
import { liteEnabled } from "@/lib/lite";

/** The dashboard's "pick a plan" block, for someone without a plan once the new plans are on. */
export default function PlanGate() {
  const { tier, balance } = useSparks();
  return liteEnabled() && balance !== null && tier === "free" ? <PlanChooser current="free" /> : null;
}
