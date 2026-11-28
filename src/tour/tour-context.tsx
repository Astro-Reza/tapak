import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { Route } from "@/lib/router";
import { useMission } from "@/sim/mission";
import { getStepById, SCREEN_STEPS, STEP_FINAL_ID } from "./tour-data";
import type { TourContextValue, TourStepConfig, TourStoragePayload } from "./types";

const STORAGE_KEY = "marswalk.tour.v1";

const TourContext = createContext<TourContextValue | null>(null);

function loadStorage(): { seenScreens: string[]; skipAll: boolean } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { seenScreens: [], skipAll: false };
    const parsed = JSON.parse(raw) as Partial<TourStoragePayload>;
    return {
      seenScreens: Array.isArray(parsed.seenScreens) ? parsed.seenScreens : [],
      skipAll: Boolean(parsed.skipAll),
    };
  } catch {
    return { seenScreens: [], skipAll: false };
  }
}

function saveStorage(seenScreens: string[], skipAll: boolean): void {
  try {
    const payload: TourStoragePayload = {
      version: 1,
      seenScreens,
      skipAll,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
  }
}

export function TourProvider({
  route,
  onNavigate,
  children,
  demoHazard = false,
}: {
  route: Route;
  onNavigate?: (route: Route) => void;
  children: ReactNode;
  demoHazard?: boolean;
}) {
  const initial = useMemo(loadStorage, []);
  const [seenScreens, setSeenScreens] = useState<string[]>(initial.seenScreens);
  const [skipAll, setSkipAll] = useState<boolean>(initial.skipAll);
  const [activeStepId, setActiveStepId] = useState<number | null>(null);

  useEffect(() => {
    saveStorage(seenScreens, skipAll);
  }, [seenScreens, skipAll]);

  let missionEv: { verdict?: string; go?: boolean } | null = null;
  try {
    const mission = useMission();
    missionEv = mission.ev;
  } catch {
  }

  const isSafetyInterrupted = Boolean(
    demoHazard ||
      (missionEv && (missionEv.verdict === "NO-GO" || missionEv.go === false))
  );

  useEffect(() => {
    if (skipAll || isSafetyInterrupted) {
      return;
    }

    if (activeStepId !== null) {
      return;
    }

    if (!seenScreens.includes(route)) {
      const stepIds = SCREEN_STEPS[route];
      if (stepIds && stepIds.length > 0) {
        setActiveStepId(stepIds[0]);
      }
    }
  }, [route, seenScreens, skipAll, isSafetyInterrupted, activeStepId]);

  const activeStep: TourStepConfig | null = useMemo(() => {
    if (activeStepId === null || isSafetyInterrupted) return null;
    return getStepById(activeStepId) ?? null;
  }, [activeStepId, isSafetyInterrupted]);

  const stepIndexInScreen = activeStep?.stepInScreen ?? 1;
  const totalStepsInScreen = activeStep?.totalInScreen ?? 1;

  const nextStep = useCallback(() => {
    if (activeStepId === null) return;

    if (activeStepId === STEP_FINAL_ID) {
      setSeenScreens((prev) => (prev.includes("hub-end") ? prev : [...prev, "hub-end"]));
      setActiveStepId(null);
      return;
    }

    if (activeStepId === STEP_FINAL_ID - 1) {
      setSeenScreens((prev) => (prev.includes("debrief") ? prev : [...prev, "debrief"]));
      if (onNavigate) {
        onNavigate("hub");
      }
      setActiveStepId(STEP_FINAL_ID);
      return;
    }

    const currentScreenSteps = SCREEN_STEPS[route] ?? [];
    const currentIndex = currentScreenSteps.indexOf(activeStepId);

    if (currentIndex >= 0 && currentIndex < currentScreenSteps.length - 1) {
      setActiveStepId(currentScreenSteps[currentIndex + 1]);
    } else {
      setSeenScreens((prev) => (prev.includes(route) ? prev : [...prev, route]));
      setActiveStepId(null);
    }
  }, [activeStepId, route, onNavigate]);

  const prevStep = useCallback(() => {
    if (activeStepId === null) return;
    if (activeStepId === STEP_FINAL_ID) return;

    const currentScreenSteps = SCREEN_STEPS[route] ?? [];
    const currentIndex = currentScreenSteps.indexOf(activeStepId);

    if (currentIndex > 0) {
      setActiveStepId(currentScreenSteps[currentIndex - 1]);
    }
  }, [activeStepId, route]);

  const skipScreenTour = useCallback(() => {
    if (activeStepId === STEP_FINAL_ID) {
      setSeenScreens((prev) => (prev.includes("hub-end") ? prev : [...prev, "hub-end"]));
    } else {
      setSeenScreens((prev) => (prev.includes(route) ? prev : [...prev, route]));
    }
    setActiveStepId(null);
  }, [activeStepId, route]);

  const skipAllTours = useCallback(() => {
    setSkipAll(true);
    setSeenScreens(["hub", "plan", "eva", "fov", "comms", "debrief", "hub-end"]);
    setActiveStepId(null);
  }, []);

  const replayTour = useCallback(
    (screenToReplay?: Route) => {
      const targetScreen = screenToReplay ?? route;
      setSkipAll(false);

      if (targetScreen === "hub") {
        if (onNavigate && route !== "hub") {
          onNavigate("hub");
        }
        setSeenScreens((prev) => prev.filter((s) => s !== "hub" && s !== "hub-end"));
        setActiveStepId(1);
      } else {
        if (onNavigate && route !== targetScreen) {
          onNavigate(targetScreen);
        }
        setSeenScreens((prev) => prev.filter((s) => s !== targetScreen));
        const stepIds = SCREEN_STEPS[targetScreen];
        if (stepIds && stepIds.length > 0) {
          setActiveStepId(stepIds[0]);
        }
      }
    },
    [route, onNavigate]
  );

  const value: TourContextValue = useMemo(
    () => ({
      activeStep,
      currentScreen: route,
      stepIndexInScreen,
      totalStepsInScreen,
      isActive: activeStep !== null && !isSafetyInterrupted,
      isInterrupted: isSafetyInterrupted,
      skipAll,
      seenScreens,
      nextStep,
      prevStep,
      skipScreenTour,
      skipAllTours,
      replayTour,
    }),
    [
      activeStep,
      route,
      stepIndexInScreen,
      totalStepsInScreen,
      isSafetyInterrupted,
      skipAll,
      seenScreens,
      nextStep,
      prevStep,
      skipScreenTour,
      skipAllTours,
      replayTour,
    ]
  );

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

export function useTour(): TourContextValue {
  const ctx = useContext(TourContext);
  if (!ctx) {
    throw new Error("useTour must be used within a <TourProvider>");
  }
  return ctx;
}
