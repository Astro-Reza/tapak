import type { Mode, PolicyId, ScienceId } from "@/engine";

export type PresetStop = { id: string; xz: [number, number]; elev: number; lat: number; lon: number; dwellMin?: number };

export type MissionPreset = {
  id: string;
  name: string;
  site: string;
  sol: number;
  coordinates: string;
  mode: Mode;
  policyId: PolicyId;
  scienceId: ScienceId;
  startLmst: number;
  stopIds: string[];
  stops?: PresetStop[];
  distanceKm: number;
  durationMin: number;
  summary: string;
  status: "Ready" | "Planned";
  tags: string[];
};

export const DEFAULT_PRESET_ID = "EVA-07";

export const formatDuration = (min: number) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, "0")} min`;

export const MARS_MISSION_PRESETS: MissionPreset[] = [
  {
    id: "EVA-07",
    name: "Jezero West Delta",
    site: "Jezero Crater West",
    sol: 412,
    coordinates: "18.44° N, 77.43° E",
    mode: "efficient",
    policyId: "engine",
    scienceId: "app-60kg",
    startLmst: 9,
    stopIds: ["63_3564", "63_4462", "64_0", "64_1568", "64_2278"],
    distanceKm: 1.33,
    durationMin: 217,
    summary: "Primary geological traverse from lander egress to delta front. Outcrop cores and regolith collection.",
    status: "Ready",
    tags: ["Delta", "Sampling", "Primary"],
  },
  {
    id: "EVA-08",
    name: "Belva Impact Rim",
    site: "Belva Crater",
    sol: 415,
    coordinates: "18.51° N, 77.38° E",
    mode: "safest",
    policyId: "hold-sheet",
    scienceId: "app-50kg",
    startLmst: 10,
    stopIds: ["63_3564", "64_2278", "64_1568", "64_0", "63_4462"],
    distanceKm: 1.44,
    durationMin: 223,
    summary: "High-elevation impact rim survey with strict 16° slope hold margins and boulder avoidance.",
    status: "Ready",
    tags: ["Impact", "Rim", "High-Slope"],
  },
  {
    id: "EVA-09",
    name: "Neretva Vallis Channel",
    site: "Neretva Riverbed",
    sol: 421,
    coordinates: "18.48° N, 77.49° E",
    mode: "balanced",
    policyId: "engine",
    scienceId: "model-40kg",
    startLmst: 9,
    stopIds: ["63_3564", "63_4462", "64_0"],
    distanceKm: 0.82,
    durationMin: 113,
    summary: "Fluvial inlet channel transect to map ancient braided river gravels and fine mudstone deposits.",
    status: "Planned",
    tags: ["Fluvial", "Mudstone", "Biosignature"],
  },
  {
    id: "EVA-10",
    name: "Séítah Dune Crossing",
    site: "South Séítah",
    sol: 428,
    coordinates: "18.42° N, 77.45° E",
    mode: "safest",
    policyId: "hold-sheet",
    scienceId: "model-40kg",
    startLmst: 11,
    stopIds: ["63_3564", "64_0", "64_1568", "64_2278"],
    distanceKm: 1.44,
    durationMin: 178,
    summary: "Navigating layered olivine-rich cumulate rocks across active ripple and sand dune corridors.",
    status: "Planned",
    tags: ["Dunes", "Olivine", "Caution"],
  },
  {
    id: "EVA-11",
    name: "Three Forks Cache",
    site: "Three Forks Delta",
    sol: 434,
    coordinates: "18.46° N, 77.41° E",
    mode: "efficient",
    policyId: "engine",
    scienceId: "app-50kg",
    startLmst: 8,
    stopIds: ["63_3564", "63_4462"],
    distanceKm: 0.3,
    durationMin: 54,
    summary: "Sample return depot route. Inspect tube drop orientation and verify witness cylinder seal integrity.",
    status: "Ready",
    tags: ["Depot", "Cache", "Recovery"],
  },
  {
    id: "EVA-12",
    name: "Margin Carbonates",
    site: "Inner Crater Wall",
    sol: 440,
    coordinates: "18.55° N, 77.34° E",
    mode: "balanced",
    policyId: "hold-sheet",
    scienceId: "model-40kg",
    startLmst: 10,
    stopIds: ["63_3564", "64_0", "63_4462", "64_1568", "64_2278"],
    distanceKm: 1.86,
    durationMin: 237,
    summary: "Paleolake shoreline carbonate bench analysis to detect potential micro-fossil stromatolite structures.",
    status: "Planned",
    tags: ["Carbonate", "Stromatolite", "Extended"],
  },
];

