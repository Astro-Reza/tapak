import type { ProfileSample, Sample, Suit } from "@/engine";
import { sampleAt } from "../../engine/index.js";
import { bearing, type WorldXZ } from "./world.ts";

export const WALK_RATES = [1, 10, 60, 240] as const;
export type WalkRate = (typeof WALK_RATES)[number];

export const advanceT = (T: number, dtSec: number, rate: number, endT: number) =>
  Math.min(endT, Math.max(0, T + (dtSec * rate) / 60));

export function pointAtDist(prof: ProfileSample[], d: number): WorldXZ {
  if (d <= prof[0].dist) return { x: prof[0].x, z: prof[0].z };
  const last = prof[prof.length - 1];
  if (d >= last.dist) return { x: last.x, z: last.z };
  let lo = 0, hi = prof.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (prof[mid].dist <= d) lo = mid;
    else hi = mid;
  }
  const a = prof[lo], b = prof[hi];
  const f = (d - a.dist) / (b.dist - a.dist || 1);
  return { x: a.x + f * (b.x - a.x), z: a.z + f * (b.z - a.z) };
}

export function routeHeading(prof: ProfileSample[], dist: number, ahead = 20): number | null {
  const total = prof[prof.length - 1].dist;
  const d0 = Math.min(dist, Math.max(total - ahead, 0));
  const from = pointAtDist(prof, d0);
  const to = pointAtDist(prof, Math.min(total, d0 + ahead));
  const dx = to.x - from.x, dz = to.z - from.z;
  return Math.hypot(dx, dz) < 1e-6 ? null : bearing(dx, dz);
}

export type RouteStep = {
  sample: Sample;
  walkMps: number;
};

export function stepRoute(prof: ProfileSample[], s: Suit, T: number, dtSec: number, rate: number, endT: number): { T: number; step: RouteStep } {
  const before = sampleAt(prof, T, s);
  const T1 = advanceT(T, dtSec, rate, endT);
  const sample = sampleAt(prof, T1, s);
  const simSec = (T1 - T) * 60;
  return { T: T1, step: { sample, walkMps: simSec > 0 ? (sample.dist - before.dist) / simSec : 0 } };
}
