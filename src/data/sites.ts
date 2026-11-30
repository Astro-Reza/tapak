export type SiteId = "jezero" | "gale";

export type Site = {
  id: SiteId;
  name: string;
  rover: string;
  weatherInstrument: string;
  dir: string;
  weather: string;
  glb: string;
  hires: boolean;
  orbital: boolean;
  regionalDtm: boolean;
};

export const SITES: Record<SiteId, Site> = {
  jezero: {
    id: "jezero",
    name: "Jezero crater",
    rover: "Perseverance",
    weatherInstrument: "MEDA",
    dir: "",
    weather: "meda_weather.json",
    glb: "terrain/terrain_draco.glb",
    hires: true,
    orbital: true,
    regionalDtm: true,
  },
  gale: {
    id: "gale",
    name: "Gale crater",
    rover: "Curiosity",
    weatherInstrument: "REMS",
    dir: "sites/gale/",
    weather: "sites/gale/weather.json",
    glb: "terrain/terrain.glb",
    hires: true,
    orbital: false,
    regionalDtm: false,
  },
};

export const DEFAULT_SITE: SiteId = "jezero";

export const isSiteId = (v: unknown): v is SiteId => typeof v === "string" && Object.hasOwn(SITES, v);
