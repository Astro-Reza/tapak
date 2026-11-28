import type { CameraPose } from "./camera-rig.ts";

export type TrackingQuality = "normal" | "limited" | "lost";

export interface PoseFrame {
  pose: CameraPose;
  tracking: TrackingQuality;
  at: number;
}

export interface CameraPoseSource {
  readonly kind: "simulated" | "device-6dof";
  current(): PoseFrame | null;
  dispose?(): void;
}

export type DevicePose = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };

export interface WorldCalibration {
  toWorld(p: DevicePose): CameraPose;
  residualM: number;
}

export const MAX_CALIBRATION_RESIDUAL_M = 2;

export function progressCounts(frame: PoseFrame | null, cal: WorldCalibration | null): boolean {
  return !!frame && frame.tracking === "normal" && !!cal && cal.residualM <= MAX_CALIBRATION_RESIDUAL_M;
}
