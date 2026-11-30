import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import {
  createLink,
  DEFAULT_SEED,
  DEFAULT_DELAY_S,
  planMission,
  validatePlan,
  type Evaluation,
  type Link,
  type LinkMessage,
  type MissionResult,
  type Mode,
  type ModelKey,
  type PolicyId,
  type ScienceId,
  type Stop,
} from "@/engine";
import { DEFAULT_PRESET_ID, MARS_MISSION_PRESETS, type MissionPreset } from "@/data/mission-presets";
import { LEGACY_PRESETS_KEY, nextPresetId, PRESETS_KEY, restorePresets } from "./presets";
import { DEFAULT_SITE } from "@/data/sites";
import { buildArPackage } from "./ar-package";
import { loadMissionData, type LoadedData } from "./load";
import { nextStopId } from "./stop-id";
import { replanFrom, type ReplanKind } from "./replan";
import { siteGeo } from "./context";

export type Settings = {
  scienceId: ScienceId;
  policyId: PolicyId;
  mode: Mode;
  startLmst: number;
  kSuit: number;
  modelKey: ModelKey;
  seed: number;
};

export type LinkLogEntry = { at: number; dir: "out" | "in"; text: string };

export type SuitStatus = { at: number; t: number; km: number; tracking: string; counts: boolean };

type MissionState = {
  data: LoadedData | null;
  error: string | null;
  busy: boolean;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  presetId: string | null;
  presets: MissionPreset[];
  applyPreset: (preset: MissionPreset) => void;
  savePreset: (preset: MissionPreset) => void;
  deletePreset: (id: string) => void;
  resetPresets: () => void;
  saveAsPreset: () => MissionPreset | null;
  addStop: (x: number, z: number, lat: number, lon: number) => string | null;
  removeStop: (index: number) => string | null;
  moveStop: (index: number, by: -1 | 1) => string | null;
  replanFromHere: (kind: ReplanKind) => { note: string } | { error: string };
  result: MissionResult | null;
  ev: Evaluation | null;
  evaT: number;
  setEvaT: (t: number) => void;
  playing: boolean;
  setPlaying: (on: boolean) => void;
  link: { delayS: number; setDelay: (s: number) => void; log: LinkLogEntry[]; sendPlan: () => void; relayOnline: boolean; suit: SuitStatus | null };
};

const Ctx = createContext<MissionState | null>(null);

const DEFAULT_PRESET = MARS_MISSION_PRESETS.find((p) => p.id === DEFAULT_PRESET_ID)!;

const DEFAULTS: Settings = {
  scienceId: DEFAULT_PRESET.scienceId,
  policyId: DEFAULT_PRESET.policyId,
  mode: DEFAULT_PRESET.mode,
  startLmst: DEFAULT_PRESET.startLmst,
  kSuit: 1,
  modelKey: "acsmScaled",
  seed: DEFAULT_SEED,
};

const PLAY_RATE = 4;

function presetStops(preset: MissionPreset, base: Stop[]): Stop[] | null {
  const byId = new Map(base.map((s) => [s.id, s]));
  const picked = preset.stops
    ? preset.stops.map((s) => ({ ...(byId.get(s.id) ?? { ...s, sols: [] }), ...(s.dwellMin !== undefined ? { dwellMin: s.dwellMin } : {}) }))
    : preset.stopIds.flatMap((id) => byId.get(id) ?? []);
  return picked.length >= 2 ? picked : null;
}

function readPresets(): MissionPreset[] {
  try {
    const ls = window.localStorage;
    return restorePresets(ls.getItem(PRESETS_KEY), ls.getItem(LEGACY_PRESETS_KEY), MARS_MISSION_PRESETS);
  } catch {
    return MARS_MISSION_PRESETS;
  }
}

export function MissionProvider({ children }: { children: ReactNode }) {
  const [baseData, setData] = useState<LoadedData | null>(null);
  const [presetId, setPresetId] = useState<string | null>(DEFAULT_PRESET.id);
  const [presets, setPresets] = useState<MissionPreset[]>(readPresets);
  const [routeSrc, setRouteSrc] = useState<MissionPreset>(DEFAULT_PRESET);
  const [stops, setStops] = useState<Stop[] | null>(null);
  const siteId = routeSrc.siteId ?? DEFAULT_SITE;
  const routeStops = useMemo(
    () => (baseData && baseData.site.id === siteId ? presetStops(routeSrc, baseData.stops) ?? baseData.stops : null),
    [baseData, routeSrc, siteId],
  );
  const draft = useMemo(
    () => (baseData && routeStops ? { ...baseData, stops: stops ?? routeStops } : null),
    [baseData, routeStops, stops],
  );
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [planned, setPlanned] = useState<{ data: LoadedData; result: MissionResult } | null>(null);
  const current = planned && planned.data.site.id === siteId ? planned : null;
  const data = current?.data ?? draft;
  const result = current?.result ?? null;
  const [busy, setBusy] = useState(true);
  const [evaT, setEvaT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [log, setLog] = useState<LinkLogEntry[]>([]);
  const [delayS, setDelayS] = useState(DEFAULT_DELAY_S);
  const linkRef = useRef<Link | null>(null);
  const [relayOnline, setRelayOnline] = useState(false);
  const [suit, setSuit] = useState<SuitStatus | null>(null);

  useEffect(() => {
    let live = true;
    loadMissionData(siteId).then(
      (d) => {
        if (!live) return;
        setData(d);
        setError(null);
      },
      (e: Error) => live && setError(`Mission data failed to load: ${e.message}`),
    );
    return () => {
      live = false;
    };
  }, [siteId]);

  const planKey = `${settings.scienceId}|${settings.policyId}|${settings.startLmst}|${settings.kSuit}|${settings.modelKey}|${settings.seed}|${draft?.stops.map((s) => s.id).join(",") ?? ""}`;
  useEffect(() => {
    if (!draft) return;
    setBusy(true);
    const id = window.setTimeout(() => {
      try {
        setPlanned({ data: draft, result: planMission(draft, settings) });
        setError(null);
      } catch (e) {
        setError(`Planning failed: ${(e as Error).message}`);
      } finally {
        setBusy(false);
      }
    }, 30);
    return () => window.clearTimeout(id);
  }, [draft, planKey]);

  const ev = result ? result.modes[settings.mode] : null;
  const endT = ev?.end?.t ?? 0;

  useEffect(() => {
    if (!playing || !endT) return;
    const id = window.setInterval(() => {
      setEvaT((t) => {
        const next = t + PLAY_RATE / 4;
        if (next >= endT) setPlaying(false);
        return Math.min(next, endT);
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [playing, endT]);

  useEffect(() => {
    const push = (e: LinkLogEntry) => setLog((l) => [e, ...l].slice(0, 8));
    const link = createLink({
      role: "master",
      relay: new URL(".", location.href).href.replace(/\/$/, ""),
      onRelay: setRelayOnline,
      onMessage: (m: LinkMessage) => {
        push({ at: Date.now(), dir: "in", text: `${m.type} received (${Math.round((Date.now() - m.sentAt) / 1000)} s after send)` });
        const p = m.payload as Partial<SuitStatus> | null;
        if (m.type === "status" && p && Number.isFinite(p.t) && Number.isFinite(p.km)) {
          setPlaying(false);
          setEvaT(Math.max(0, p.t!));
          setSuit({ at: Date.now(), t: p.t!, km: p.km!, tracking: String(p.tracking ?? "normal"), counts: p.counts !== false });
        }
      },
    });
    linkRef.current = link;
    return () => link.close();
  }, []);

  const setDelay = useCallback((s: number) => {
    linkRef.current?.setDelay(s);
    setDelayS(linkRef.current?.delayS ?? s);
  }, []);

  const sendPlan = useCallback(() => {
    const link = linkRef.current;
    if (!link || !ev?.end || !result) return;
    if (!data) return;
    const recipe = validatePlan({
      v: 1,
      mode: settings.mode,
      sliderT: settings.mode === "safest" ? 1 : settings.mode === "balanced" ? 0.5 : 0,
      modelKey: settings.modelKey,
      startLmst: settings.startLmst,
      kSuit: settings.kSuit,
      o2CapacityL: result.s.o2CapacityL,
      summary: { km: ev.end.dist / 1000, o2L: ev.end.o2 },
    });
    link.send("plan", { ...recipe, arPackage: buildArPackage({ data, result, mode: settings.mode, settings }) });
    setLog((l) => [{ at: Date.now(), dir: "out" as const, text: `plan sent · arrives in ${link.delayS} s` }, ...l].slice(0, 8));
  }, [data, ev, result, settings]);

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);

  useEffect(() => {
    try {
      window.localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
    } catch {
    }
  }, [presets]);

  const applyPreset = useCallback((preset: MissionPreset) => {
    setPresetId(preset.id);
    setRouteSrc(preset);
    setStops(null);
    setSettings((s) => ({
      ...s,
      mode: preset.mode,
      policyId: preset.policyId,
      scienceId: preset.scienceId,
      startLmst: preset.startLmst,
    }));
  }, []);

  const measure = useCallback(
    (preset: MissionPreset): MissionPreset => {
      const sameSite = baseData?.site.id === (preset.siteId ?? DEFAULT_SITE);
      const list = baseData && sameSite ? presetStops(preset, baseData.stops) : null;
      if (!baseData || !list) return preset;
      const end = planMission({ ...baseData, stops: list }, { ...settings, ...preset }).modes[preset.mode].end;
      return end ? { ...preset, distanceKm: Math.round(end.dist / 10) / 100, durationMin: Math.round(end.t) } : preset;
    },
    [baseData, settings],
  );

  const savePreset = useCallback(
    (preset: MissionPreset) => {
      const measured = measure(preset);
      setPresets((list) => (list.some((p) => p.id === measured.id) ? list.map((p) => (p.id === measured.id ? measured : p)) : [...list, measured]));
      if (presetId === measured.id) applyPreset(measured);
    },
    [measure, presetId, applyPreset],
  );

  const deletePreset = useCallback((id: string) => setPresets((list) => list.filter((p) => p.id !== id)), []);

  const resetPresets = useCallback(() => setPresets(MARS_MISSION_PRESETS), []);

  const saveAsPreset = useCallback((): MissionPreset | null => {
    const end = current?.result.modes[settings.mode].end;
    if (!current || !end) return null;
    const base = presets.find((p) => p.id === presetId) ?? DEFAULT_PRESET;
    const list = current.data.stops;
    const custom = list.some((s) => s.dwellMin !== undefined || !baseData?.stops.some((b) => b.id === s.id));
    const preset: MissionPreset = {
      ...base,
      id: nextPresetId(presets),
      name: `${base.name} (edited)`,
      mode: settings.mode,
      policyId: settings.policyId,
      scienceId: settings.scienceId,
      startLmst: settings.startLmst,
      stopIds: list.map((s) => s.id),
      distanceKm: Math.round(end.dist / 10) / 100,
      durationMin: Math.round(end.t),
      status: "Planned",
      tags: [...new Set([...base.tags.filter((t) => t !== "Primary"), "Custom"])],
    };
    if (custom) preset.stops = list.map(({ id, xz, elev, lat, lon, dwellMin }) => ({ id, xz, elev, lat, lon, ...(dwellMin !== undefined ? { dwellMin } : {}) }));
    else delete preset.stops;
    setPresets((all) => [...all, preset]);
    setPresetId(preset.id);
    setRouteSrc(preset);
    setStops(null);
    return preset;
  }, [current, settings, presets, presetId, baseData]);

  const addStop = useCallback(
    (x: number, z: number, lat: number, lon: number): string | null => {
      if (!baseData || baseData.site.id !== siteId) return "Mission data is not loaded";
      const g = baseData.grid;
      const r = Math.floor((z - g.z0) / g.cell[1]), c = Math.floor((x - g.x0) / g.cell[0]);
      if (r < 0 || c < 0 || r >= g.rows || c >= g.cols) return "That point is outside the planning terrain";
      const elev = g.elev[r * g.cols + c];
      if (!Number.isFinite(elev)) return "No terrain data at that point";
      setStops((cur) => {
        const list = cur ?? routeStops ?? baseData.stops;
        return [...list, { id: nextStopId(list), xz: [x, z], elev, lat, lon, sols: [] }];
      });
      return null;
    },
    [baseData, routeStops, siteId],
  );
  const removeStop = useCallback(
    (index: number): string | null => {
      const list = stops ?? routeStops;
      if (!list) return "Mission data is not loaded";
      if (index <= 0) return "The start cannot be removed";
      if (list.length <= 2) return "A route needs at least one stop besides the start";
      if (index >= list.length) return "No such stop";
      setStops(list.filter((_, i) => i !== index));
      return null;
    },
    [stops, routeStops],
  );

  const moveStop = useCallback(
    (index: number, by: -1 | 1): string | null => {
      const list = stops ?? routeStops;
      if (!list) return "Mission data is not loaded";
      const to = index + by;
      if (index <= 0 || to <= 0) return "The start stays first";
      if (index >= list.length || to >= list.length) return "No stop to swap with";
      const next = [...list];
      [next[index], next[to]] = [next[to], next[index]];
      setStops(next);
      return null;
    },
    [stops, routeStops],
  );

  const replanFromHere = useCallback(
    (kind: ReplanKind): { note: string } | { error: string } => {
      const ev = current?.result.modes[settings.mode];
      if (!current || !ev) return { error: "No route to replan" };
      const { toLonLat } = siteGeo(current.data);
      const r = replanFrom(current.data.stops, ev, evaT, kind, (x, z) => {
        const [lon, lat] = toLonLat(x, z);
        return [lat, lon];
      });
      if ("error" in r) return r;
      setStops(r.stops);
      return { note: r.note };
    },
    [current, settings.mode, evaT],
  );

  const value = useMemo<MissionState>(
    () => ({
      data,
      error,
      busy,
      settings,
      update,
      presetId,
      presets,
      applyPreset,
      savePreset,
      deletePreset,
      resetPresets,
      saveAsPreset,
      addStop,
      removeStop,
      moveStop,
      replanFromHere,
      result,
      ev,
      evaT: Math.min(evaT, endT || evaT),
      setEvaT,
      playing,
      setPlaying,
      link: { delayS, setDelay, log, sendPlan, relayOnline, suit },
    }),
    [data, error, busy, settings, update, presetId, presets, applyPreset, savePreset, deletePreset, resetPresets, saveAsPreset, addStop, removeStop, moveStop, replanFromHere, result, ev, evaT, endT, playing, delayS, setDelay, log, sendPlan, relayOnline, suit],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMission(): MissionState {
  const m = useContext(Ctx);
  if (!m) throw new Error("useMission must be used inside MissionProvider");
  return m;
}
