import { useEffect, useState, type ComponentProps } from "react";

import { TopBar } from "@/components/marswalk/top-bar";
import { MARS_MISSION_PRESETS } from "@/data/mission-presets";
import type { Route } from "@/lib/router";
import { useTour } from "@/tour";
import { useMission } from "./mission";
import { fmtLmst, MARS_HOUR_MIN } from "./view";

export function MissionTopBar({ route, fallback, onHelp, ...rest }: Omit<ComponentProps<typeof TopBar>, "clock"> & { route: Route; fallback: string }) {
  const { settings, ev, evaT, link, presetId } = useMission();
  const preset = MARS_MISSION_PRESETS.find((p) => p.id === presetId);
  let tourReplay: (() => void) | undefined;
  try {
    const tour = useTour();
    tourReplay = () => tour.replayTour(route);
  } catch {
  }
  const handleHelp = onHelp ?? tourReplay;
  const start = settings.startLmst;
  const end = ev?.end?.t;
  const t = route === "eva" || route === "fov" || route.startsWith("comms") ? evaT : route === "debrief" ? end : 0;
  const clock = t == null || !ev ? fallback : fmtLmst(start + t / MARS_HOUR_MIN);
  const s = link.suit;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!s) return;
    const id = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [s]);
  const suit = !s ? undefined
    : Date.now() - s.at > 6000 + link.delayS * 1000 ? "Suit link lost"
    : `Suit live · ${s.km.toFixed(2)} km${s.counts ? "" : ` · paused (${s.tracking})`}`;
  return <TopBar route={route} clock={clock} suit={suit} mission={preset ? { id: preset.id, site: preset.site, sol: preset.sol } : undefined} onHelp={handleHelp} {...rest} />;
}
