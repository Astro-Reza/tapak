import type { Grid, MissionData, Stop, WeatherHour } from "@/engine";
import { SITES, type Site, type SiteId } from "@/data/sites";

const url = (path: string) => `${import.meta.env.BASE_URL}data/${path}`;

export type TerrainMeta = {
  size: [number, number];
  elevMin: number;
  elevMax: number;
  center: { lat: number; lon: number };
};

export type SiteAssets = { glb: string; ortho: string };

export type LoadedData = MissionData & {
  site: Site;
  assets: SiteAssets;
  terrain: TerrainMeta;
  credits: string[];
  weather: { credit: string; sols: number[] };
};

async function get(path: string): Promise<Response> {
  const r = await fetch(url(path));
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r;
}

const missions = new Map<SiteId, Promise<LoadedData>>();

export function loadMissionData(id: SiteId): Promise<LoadedData> {
  let p = missions.get(id);
  if (!p) {
    p = readMission(SITES[id]).catch((e) => {
      missions.delete(id);
      throw e;
    });
    missions.set(id, p);
  }
  return p;
}

async function readMission(site: Site): Promise<LoadedData> {
  const [app, wx, bin] = await Promise.all([
    get(`${site.dir}app/app.json`).then((r) => r.json()),
    get(site.weather).then((r) => r.json()),
    get(`${site.dir}app/grid.bin`).then((r) => r.arrayBuffer()),
  ]);
  const g = app.grid;
  const n = g.rows * g.cols;
  const raw = new Float32Array(bin);
  if (raw.length !== 4 * n) throw new Error(`grid.bin has ${raw.length} values, expected ${4 * n}`);
  const grid: Grid = {
    rows: g.rows,
    cols: g.cols,
    cell: g.cell,
    x0: g.x0,
    z0: g.z0,
    elev: raw.subarray(0, n),
    slope: raw.subarray(n, 2 * n),
    sky: raw.subarray(2 * n, 3 * n),
    rough: raw.subarray(3 * n),
  };
  const stops: Stop[] = app.stops;
  if (!Array.isArray(stops) || stops.length < 2) throw new Error("app.json: need at least 2 stops");
  const elevs = stops.map((s) => s.elev).sort((a, b) => a - b);
  return {
    site,
    assets: { glb: url(`${site.dir}${site.glb}`), ortho: url(`${site.dir}terrain/ortho.jpg`) },
    grid,
    stops,
    hourly: wx.hourly as WeatherHour[],
    refElev: elevs[elevs.length >> 1],
    terrain: { size: app.terrain.size, elevMin: app.terrain.elev_min, elevMax: app.terrain.elev_max, center: app.terrain.center },
    credits: app.credits ?? [],
    weather: { credit: wx.credit, sols: wx.sols },
  };
}

export type OrbitalLayerMeta = {
  id: string;
  name: string;
  unit: string;
  ramp: string;
  range: [number, number];
  min: number;
  max: number;
  coverage: number;
  nativeM: number;
  source: string;
};

export type OrbitalLayers = {
  layers: (OrbitalLayerMeta & { values: Float32Array })[];
  credits: string[];
};

export type GridSpec = { rows: number; cols: number; cell: [number, number]; x0: number; z0: number };
export type Hires = GridSpec & {
  slope: Uint8Array;
  step: number;
  shadeUrl: string;
};

async function greyPixels(path: string, w: number, h: number): Promise<Uint8Array> {
  const bmp = await createImageBitmap(await (await get(path)).blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  if (bmp.width !== w || bmp.height !== h) throw new Error(`${path}: ${bmp.width} x ${bmp.height}, expected ${w} x ${h}`);
  const ctx = new OffscreenCanvas(w, h).getContext("2d")!;
  ctx.drawImage(bmp, 0, 0);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4];
  return out;
}

const hiresBySite = new Map<SiteId, Promise<Hires>>();

export function loadHires(site: Site): Promise<Hires> {
  let p = hiresBySite.get(site.id);
  if (p) return p;
  const dir = `${site.dir}layers/`;
  p = site.hires
    ? get(`${dir}hires.json`)
        .then((r) => r.json())
        .then(async (m) => {
          const g = m.grid;
          return { ...g, slope: await greyPixels(`${dir}${m.slope.file}`, g.cols, g.rows), step: m.slope.step, shadeUrl: url(`${dir}${m.shade.file}`) };
        })
    : Promise.reject(new Error(`no 1 m slope for ${site.name}`));
  p = p.catch((e) => {
    hiresBySite.delete(site.id);
    throw e;
  });
  hiresBySite.set(site.id, p);
  return p;
}

const orbitalBySite = new Map<SiteId, Promise<OrbitalLayers>>();

export function loadOrbitalLayers(site: Site): Promise<OrbitalLayers> {
  let p = orbitalBySite.get(site.id);
  if (p) return p;
  p = site.orbital ? readOrbital(`${site.dir}layers/`) : Promise.reject(new Error(`no CRISM or THEMIS layers for ${site.name} yet`));
  p = p.catch((e) => {
    orbitalBySite.delete(site.id);
    throw e;
  });
  orbitalBySite.set(site.id, p);
  return p;
}

function readOrbital(dir: string): Promise<OrbitalLayers> {
  return Promise.all([
    get(`${dir}layers.json`).then((r) => r.json()),
    get(`${dir}layers.bin`).then((r) => r.arrayBuffer()),
  ]).then(([meta, bin]) => {
    const n = meta.grid.rows * meta.grid.cols;
    const raw = new Float32Array(bin);
    if (raw.length !== meta.layers.length * n) throw new Error(`layers.bin has ${raw.length} values, expected ${meta.layers.length * n}`);
    return {
      layers: meta.layers.map((l: OrbitalLayerMeta, k: number) => ({ ...l, values: raw.subarray(k * n, (k + 1) * n) })),
      credits: Array.isArray(meta.credits) ? meta.credits : [String(meta.credits)],
    };
  });
}
