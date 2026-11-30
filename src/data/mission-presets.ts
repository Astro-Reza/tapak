import type { Mode, PolicyId, ScienceId } from "@/engine";
import type { SiteId } from "./sites";

export type PresetStop = { id: string; xz: [number, number]; elev: number; lat: number; lon: number; dwellMin?: number };

export type MissionPreset = {
  id: string;
  siteId?: SiteId;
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
    stopIds: ["63_3564", "BEL1", "BEL2", "BEL3"],
    stops: [
      { id: "63_3564", xz: [316.5, -49], elev: -1860.4, lat: 18.46008602, lon: 77.27466166 },
      { id: "BEL1", xz: [200, -250], elev: -1827.8, lat: 18.46347712, lon: 77.27259026 },
      { id: "BEL2", xz: [50, -450], elev: -1779.6, lat: 18.46685115, lon: 77.26992326 },
      { id: "BEL3", xz: [100, -560], elev: -1783.7, lat: 18.46870711, lon: 77.27081294 },
    ],
    distanceKm: 1.43,
    durationMin: 181,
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
    stopIds: ["63_3564", "NER1", "NER2", "NER3"],
    stops: [
      { id: "63_3564", xz: [316.5, -49], elev: -1860.4, lat: 18.46008602, lon: 77.27466166 },
      { id: "NER1", xz: [400, 250], elev: -1857.9, lat: 18.45504172, lon: 77.27614538 },
      { id: "NER2", xz: [520, 420], elev: -1881.4, lat: 18.45217378, lon: 77.27827894 },
      { id: "NER3", xz: [600, 300], elev: -1898.4, lat: 18.45419851, lon: 77.27970221 },
    ],
    distanceKm: 1.19,
    durationMin: 168,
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
    stopIds: ["63_3564", "SEI1", "SEI2", "SEI3"],
    stops: [
      { id: "63_3564", xz: [316.5, -49], elev: -1860.4, lat: 18.46008602, lon: 77.27466166 },
      { id: "SEI1", xz: [250, 150], elev: -1829.7, lat: 18.4567286, lon: 77.27347799 },
      { id: "SEI2", xz: [150, 250], elev: -1796.9, lat: 18.45504127, lon: 77.27169909 },
      { id: "SEI3", xz: [0, 300], elev: -1768.6, lat: 18.45419742, lon: 77.26903113 },
    ],
    distanceKm: 1.07,
    durationMin: 170,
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
    stopIds: ["63_3564", "TFC1"],
    stops: [
      { id: "63_3564", xz: [316.5, -49], elev: -1860.4, lat: 18.46008602, lon: 77.27466166 },
      { id: "TFC1", xz: [440, 30], elev: -1882, lat: 18.45875353, lon: 77.27685762 },
    ],
    distanceKm: 0.31,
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
    stopIds: ["63_3564", "MRG1", "MRG2", "MRG3", "MRG4"],
    stops: [
      { id: "63_3564", xz: [316.5, -49], elev: -1860.4, lat: 18.46008602, lon: 77.27466166 },
      { id: "MRG1", xz: [550, -100], elev: -1908, lat: 18.46094703, lon: 77.27881449 },
      { id: "MRG2", xz: [750, -200], elev: -1949.9, lat: 18.46263455, lon: 77.28237189 },
      { id: "MRG3", xz: [850, 0], elev: -1944.5, lat: 18.45926043, lon: 77.28414964 },
      { id: "MRG4", xz: [700, 150], elev: -1916.9, lat: 18.45672943, lon: 77.2814813 },
    ],
    distanceKm: 1.43,
    durationMin: 222,
    summary: "Paleolake shoreline carbonate bench analysis to detect potential micro-fossil stromatolite structures.",
    status: "Planned",
    tags: ["Carbonate", "Stromatolite", "Extended"],
  },
  {
    id: "GALE-01",
    siteId: "gale",
    name: "Vera Rubin Ridge Ascent",
    site: "Gale Crater, Mount Sharp",
    sol: 446,
    coordinates: "4.72° S, 137.37° E",
    mode: "balanced",
    policyId: "engine",
    scienceId: "model-40kg",
    startLmst: 10,
    stopIds: ["msl-64_0", "msl-65_0", "msl-66_0", "msl-67_216"],
    distanceKm: 1.55,
    durationMin: 175,
    summary: "Climb from the ridge foot onto the hematite-bearing Vera Rubin Ridge along Curiosity's sol 1726-1887 path.",
    status: "Planned",
    tags: ["Gale", "Hematite", "Climb"],
  },
  {
    id: "GALE-02",
    siteId: "gale",
    name: "Vera Rubin Ridge Crest",
    site: "Gale Crater, Mount Sharp",
    sol: 452,
    coordinates: "4.72° S, 137.38° E",
    mode: "efficient",
    policyId: "engine",
    scienceId: "app-50kg",
    startLmst: 10,
    stopIds: ["msl-64_0", "msl-70_1554", "msl-69_1384", "msl-72_2272"],
    distanceKm: 2.22,
    durationMin: 192,
    summary: "Long traverse across the top of Vera Rubin Ridge, following Curiosity's sol 2012-2161 stops.",
    status: "Planned",
    tags: ["Gale", "Ridge Top", "Long"],
  },
];
