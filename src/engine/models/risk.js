
export const RISK_WEIGHTS = { slope: 0.6, rough: 0.2, steepDown: 0.1, fatigue: 0.1 };

export function riskSegment({ slopeDeg, roughness = 0, grade_pct = 0, fatigue = 0 }, slopeMaxDeg, w = RISK_WEIGHTS) {
  const i = grade_pct / 100;
  return w.slope * (slopeDeg / slopeMaxDeg) ** 2 + w.rough * roughness
    + w.steepDown * Math.max(0, -i - 0.20) + w.fatigue * fatigue;
}
