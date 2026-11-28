import { clampXZ, type Bounds, type WorldXZ } from "./world.ts";

export type MoveInput = { forward: number; right: number; fast: boolean };
export const NO_MOVE: MoveInput = { forward: 0, right: 0, fast: false };

export const EXPLORE_MPS = 1.2;
export const EXPLORE_FAST_X = 10;

export function stepExplore(p: WorldXZ, move: MoveInput, yaw: number, dtSec: number, bounds: Bounds): { p: WorldXZ; movedM: number } {
  let f = move.forward, r = move.right;
  const len = Math.hypot(f, r);
  if (len < 1e-6) return { p, movedM: 0 };
  if (len > 1) { f /= len; r /= len; }
  const step = EXPLORE_MPS * (move.fast ? EXPLORE_FAST_X : 1) * dtSec;
  const fx = Math.sin(yaw), fz = -Math.cos(yaw);
  const rx = Math.cos(yaw), rz = Math.sin(yaw);
  const next = clampXZ({ x: p.x + (fx * f + rx * r) * step, z: p.z + (fz * f + rz * r) * step }, bounds);
  return { p: next, movedM: Math.hypot(next.x - p.x, next.z - p.z) };
}
