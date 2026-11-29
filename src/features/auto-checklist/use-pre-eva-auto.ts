import { useMemo } from "react";

import { PRE_EVA_BLOCKS } from "@/data/eva-checklist";
import { useStore } from "@/lib/store";
import { useMission } from "@/sim/mission";
import { autoChecks, withAuto } from "./auto-checks";

export function usePreEvaAuto() {
  const { ev, result } = useMission();
  const { done } = useStore();
  const auto = useMemo(() => autoChecks(PRE_EVA_BLOCKS, ev, result), [ev, result]);
  const preDone = useMemo(() => withAuto(done.pre, auto), [done.pre, auto]);
  return { auto, done: preDone };
}
