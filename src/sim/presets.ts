import type { MissionPreset, PresetStop } from "@/data/mission-presets";
import { isSiteId } from "../data/sites.ts";

export const PRESETS_KEY = "marswalk.presets.v2";
export const LEGACY_PRESETS_KEY = "marswalk.presets.v1";

const MODES = new Set(["efficient", "balanced", "safest"]);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === "string";

function parseStop(v: unknown): PresetStop | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  const xz = s.xz;
  if (!isStr(s.id) || !Array.isArray(xz) || xz.length !== 2 || !isNum(xz[0]) || !isNum(xz[1])) return null;
  if (!isNum(s.elev) || !isNum(s.lat) || !isNum(s.lon)) return null;
  if (s.dwellMin !== undefined && !isNum(s.dwellMin)) return null;
  return { id: s.id, xz: [xz[0], xz[1]], elev: s.elev, lat: s.lat, lon: s.lon, ...(isNum(s.dwellMin) ? { dwellMin: s.dwellMin } : {}) };
}

function parsePreset(v: unknown): MissionPreset | null {
  if (!v || typeof v !== "object") return null;
  const p = v as Record<string, unknown>;
  const strs = ["id", "name", "site", "coordinates", "policyId", "scienceId", "summary"] as const;
  if (!strs.every((k) => isStr(p[k]))) return null;
  if (!isStr(p.mode) || !MODES.has(p.mode)) return null;
  if (!isNum(p.sol) || !isNum(p.startLmst) || !isNum(p.distanceKm) || !isNum(p.durationMin)) return null;
  if (!Array.isArray(p.stopIds) || !p.stopIds.every(isStr)) return null;
  if (p.status !== "Ready" && p.status !== "Planned") return null;
  if (p.siteId !== undefined && !isSiteId(p.siteId)) return null;
  const tags = Array.isArray(p.tags) ? p.tags.filter(isStr) : [];
  let stops: PresetStop[] | undefined;
  if (p.stops !== undefined) {
    if (!Array.isArray(p.stops)) return null;
    const parsed = p.stops.map(parseStop);
    if (parsed.some((s) => !s) || parsed.length < 2) return null;
    stops = parsed as PresetStop[];
  }
  return { ...(p as MissionPreset), tags, ...(stops ? { stops } : {}) };
}

export function parsePresets(raw: string | null): MissionPreset[] | null {
  if (raw == null) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(v)) return null;
  const out = v.map(parsePreset);
  if (out.some((p) => !p)) return null;
  const list = out as MissionPreset[];
  return new Set(list.map((p) => p.id)).size === list.length ? list : null;
}

export function nextPresetId(list: { id: string }[]): string {
  const used = list.map((p) => /^EVA-(\d+)$/.exec(p.id)).map((m) => (m ? Number(m[1]) : 0));
  return `EVA-${String(Math.max(0, ...used) + 1).padStart(2, "0")}`;
}

export function withBuiltinRoutes(list: MissionPreset[], builtins: MissionPreset[]): MissionPreset[] {
  const byId = new Map(builtins.map((b) => [b.id, b]));
  return list.map((p) => {
    const b = byId.get(p.id);
    if (!b?.stops || p.stops) return p;
    return { ...p, stopIds: b.stopIds, stops: b.stops, distanceKm: b.distanceKm, durationMin: b.durationMin };
  });
}

export function restorePresets(current: string | null, legacy: string | null, builtins: MissionPreset[]): MissionPreset[] {
  const saved = parsePresets(current);
  if (saved) return withBuiltinRoutes(saved, builtins);
  const old = parsePresets(legacy);
  if (!old) return builtins;
  const ids = new Set(old.map((p) => p.id));
  return [...withBuiltinRoutes(old, builtins), ...builtins.filter((b) => !ids.has(b.id))];
}
