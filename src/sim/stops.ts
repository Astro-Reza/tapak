import type { Evaluation } from "@/engine";

export const stopName = (id: string) => {
  if (/^TURN\d+$/.test(id)) return "Turn-back point";
  const [site, drive] = id.split("_");
  return drive ? `Site ${site} · drive ${drive}` : id;
};

export function arrivalIndices(ev: Evaluation): number[] {
  const prof = ev.prof!;
  const idx = ev.plan.legs.slice(1).map((leg) => prof.findIndex((p) => p.i === leg.startIdx));
  return [0, ...idx, prof.length - 1];
}
