export const HR_REST = 70;
export const HR_MAX = 185;
export const VO2_REST = 3.5;
export const VO2_MAX = 45;
export const BATTERY_RATED_MIN = 8 * 60;

export function heartRate(o2Lpm: number, bodyKg: number): number {
  const vo2 = (o2Lpm * 1000) / bodyKg;
  const f = Math.min(1, Math.max(0, (vo2 - VO2_REST) / (VO2_MAX - VO2_REST)));
  return Math.round(HR_REST + f * (HR_MAX - HR_REST));
}

export function batteryPct(minutes: number): number {
  return Math.max(0, 100 * (1 - minutes / BATTERY_RATED_MIN));
}

export type LinkBars = { bars: 0 | 1 | 2 | 3 | 4; label: string };

export function linkBars(relayOnline: boolean, suitAgeS: number | null, delayS: number): LinkBars {
  if (!relayOnline) return { bars: 1, label: "Relay offline" };
  if (suitAgeS == null) return { bars: 3, label: `Relay online · ${delayS} s delay · no suit status yet` };
  if (suitAgeS > 120) return { bars: 2, label: `Relay online · last suit status ${Math.round(suitAgeS / 60)} min ago` };
  return { bars: 4, label: `Relay online · suit status ${Math.round(suitAgeS)} s ago` };
}
