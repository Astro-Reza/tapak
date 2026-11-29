import type { Evaluation, Stop } from "../engine/index.js";
import { arrivalIndices } from "./stops.ts";

export type ReplanKind = "return" | "skip";
export type Replan = { stops: Stop[]; note: string } | { error: string };

const turnId = (stops: Stop[]) => {
  const used = stops.map((s) => /^TURN(\d+)$/.exec(s.id)).map((m) => (m ? Number(m[1]) : 0));
  return `TURN${Math.max(0, ...used) + 1}`;
};

export function replanFrom(
  stops: Stop[],
  ev: Evaluation,
  T: number,
  kind: ReplanKind,
  toLatLon: (x: number, z: number) => [number, number],
): Replan {
  const prof = ev.prof;
  if (!prof || !ev.end) return { error: "No route to replan" };
  const arr = arrivalIndices(ev);
  const n = stops.length;
  let j = 0;
  for (let k = 0; k < prof.length; k++) if (prof[k].t - (prof[k].dwell ?? 0) <= T) j = k;
  let v = 0;
  for (let k = 1; k < n; k++) if (arr[k] <= j) v = k;
  const homeward = j >= arr[n - 1] && T >= prof[arr[n - 1]].t;
  if (kind === "skip") {
    if (v === n - 1) return { error: homeward ? "Already on the way home" : "No stop left to skip" };
  } else if (homeward || (j === 0 && v === 0)) {
    return { error: homeward ? "Already on the way home" : "Still at the start" };
  }
  const kept = stops.slice(0, v + 1);
  const atStop = v > 0 && arr[v] === j;
  if (atStop) {
    const p = prof[j];
    const arrive = p.t - (p.dwell ?? 0);
    if (kind === "return") kept[v] = { ...kept[v], dwellMin: Math.max(0, T - arrive) };
  } else if (j > 0) {
    const p = prof[j];
    const [lat, lon] = toLatLon(p.x, p.z);
    kept.push({ id: turnId(stops), xz: [p.x, p.z], elev: p.y, lat, lon, sols: [], dwellMin: 0 });
  }
  if (kind === "return") return { stops: kept, note: "Returning from here · replanning" };
  const rest = stops.slice(v + 1);
  return { stops: [...kept, ...rest.slice(1)], note: `${rest[0].id} skipped · replanning` };
}
