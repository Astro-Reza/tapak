import { wrapPi } from "./world.ts";

export const EYE_M = 1.7;

const DEG = Math.PI / 180;
export const PITCH_MIN = -60 * DEG;
export const PITCH_MAX = 50 * DEG;
export const clampPitch = (p: number) => Math.min(Math.max(p, PITCH_MIN), PITCH_MAX);

export type CameraPose = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };

export type Body = { x: number; z: number; ground: number; heading: number };

export type Look = { yaw: number; pitch: number };

export const damp = (cur: number, target: number, rate: number, dtSec: number) =>
  cur + (target - cur) * (1 - Math.exp(-rate * dtSec));

export const dampAngle = (cur: number, target: number, rate: number, dtSec: number) =>
  cur + wrapPi(target - cur) * (1 - Math.exp(-rate * dtSec));

export const BOB_LEVELS = { off: 0, reduced: 0.4, normal: 1 } as const;
export type BobLevel = keyof typeof BOB_LEVELS;

const BOB_VERTICAL_M = 0.028;
const BOB_LATERAL_M = 0.012;
const BOB_FULL_MPS = 1.1;

export type Bob = { amp: number; phase: number; vertical: number; lateral: number };
export const BOB_REST: Bob = { amp: 0, phase: 0, vertical: 0, lateral: 0 };

export function stepBob(b: Bob, dtSec: number, walkMps: number, intensity: number): Bob {
  const pace = Math.min(Math.max(walkMps, 0) / BOB_FULL_MPS, 1);
  const amp = damp(b.amp, intensity * pace, 4, dtSec);
  if (amp < 1e-4) return BOB_REST;
  const strideHz = 0.75 + 0.35 * pace;
  const phase = (b.phase + 2 * Math.PI * strideHz * dtSec) % (2 * Math.PI);
  return { amp, phase, vertical: amp * BOB_VERTICAL_M * Math.sin(2 * phase), lateral: amp * BOB_LATERAL_M * Math.sin(phase) };
}

export function composeCamera(body: Body, basePitch: number, look: Look, bob: Bob): CameraPose {
  const rx = Math.cos(body.heading), rz = Math.sin(body.heading);
  return {
    x: body.x + rx * bob.lateral,
    y: body.ground + EYE_M + bob.vertical,
    z: body.z + rz * bob.lateral,
    yaw: body.heading + look.yaw,
    pitch: clampPitch(basePitch + look.pitch),
    roll: 0,
  };
}

export const samePose = (a: CameraPose | null, b: CameraPose) =>
  !!a && Math.abs(a.x - b.x) < 1e-4 && Math.abs(a.y - b.y) < 1e-4 && Math.abs(a.z - b.z) < 1e-4 &&
  Math.abs(a.yaw - b.yaw) < 1e-5 && Math.abs(a.pitch - b.pitch) < 1e-5;
