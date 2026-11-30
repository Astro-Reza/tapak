import { FAILURE_TEXT, MODES, P_GO_CAUTION, type Band, type Evaluation, type Mode, type Risk, type Suit } from "../../engine/index.js";

export type RiskRow = { label: string; unit: string; band: Band; max: number; fmt: (v: number) => string };

const minutes = (v: number) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, "0")}`;
const litres = (v: number) => v.toFixed(0);

export function riskRows(risk: Risk, s: Suit): RiskRow[] {
  return [
    { label: "EVA time", unit: "h:mm", band: risk.bands.evaMin, max: s.evaLimitMin, fmt: minutes },
    { label: "O2 left at return", unit: "L", band: risk.bands.o2LeftL, max: s.o2CapacityL, fmt: litres },
    { label: "Lowest walk-back margin", unit: "L", band: risk.bands.marginL, max: s.o2CapacityL, fmt: litres },
  ];
}

export const pct = (p: number) => `${Math.round(p * 100)}%`;

export function riskTone(risk: Risk): "safe" | "caution" | "danger" {
  return risk.pGo >= P_GO_CAUTION ? "safe" : risk.pGo >= 0.5 ? "caution" : "danger";
}

export function riskSummary(risk: Risk): string {
  const failed = risk.n - Math.round(risk.pGo * risk.n);
  if (!failed) return `All ${risk.n} samples GO`;
  return `${failed} of ${risk.n} samples fail${risk.top ? `, mostly on the ${FAILURE_TEXT[risk.top]}` : ""}`;
}

export function mostRobust(modes: Record<Mode, Evaluation>, current: Mode): Mode {
  let best = current;
  for (const m of MODES) {
    const p = modes[m].risk?.pGo ?? -1, b = modes[best].risk?.pGo ?? -1;
    if (p > b) best = m;
  }
  return best;
}

export function bandSpan(band: Band, lo: number, hi: number): { left: number; width: number; mid: number } {
  const span = hi - lo || 1, at = (v: number) => Math.min(100, Math.max(0, (100 * (v - lo)) / span));
  return { left: at(band.p10), width: Math.max(1, at(band.p90) - at(band.p10)), mid: at(band.p50) };
}
