import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { planMission, type Stop } from "../engine/index.js";
import { DEFAULT_PRESET_ID, formatDuration, MARS_MISSION_PRESETS } from "./mission-presets.ts";
import { DEFAULT_SITE, SITES, type SiteId } from "./sites.ts";

const pub = (p: string) => new URL(`../../public/data/${p}`, import.meta.url);

function siteData(id: SiteId) {
  const site = SITES[id];
  const app = JSON.parse(readFileSync(pub(`${site.dir}app/app.json`), "utf8"));
  const n = app.grid.rows * app.grid.cols;
  const raw = new Float32Array(readFileSync(pub(`${site.dir}app/grid.bin`)).buffer.slice(0));
  assert.equal(raw.length, 4 * n, `${id} grid.bin matches app.json`);
  const grid = { ...app.grid, elev: raw.subarray(0, n), slope: raw.subarray(n, 2 * n), sky: raw.subarray(2 * n, 3 * n), rough: raw.subarray(3 * n) };
  const wx = JSON.parse(readFileSync(pub(site.weather), "utf8"));
  assert.equal(wx.hourly.length, 24, `${id} weather has 24 hours`);
  const elevs = app.stops.map((s: { elev: number }) => s.elev).sort((a: number, b: number) => a - b);
  const stops: Stop[] = app.stops;
  return { grid, stops, byId: new Map(stops.map((s) => [s.id, s])), hourly: wx.hourly, refElev: elevs[elevs.length >> 1] };
}

const sites = new Map((Object.keys(SITES) as SiteId[]).map((id) => [id, siteData(id)]));
const siteOf = (p: { siteId?: SiteId }) => sites.get(p.siteId ?? DEFAULT_SITE)!;

assert.ok(MARS_MISSION_PRESETS.some((p) => p.id === DEFAULT_PRESET_ID));
const def = MARS_MISSION_PRESETS.find((p) => p.id === DEFAULT_PRESET_ID)!;
assert.deepEqual(def.stopIds, siteOf(def).stops.map((s) => s.id), "default preset walks the dataset route");
assert.equal(new Set(MARS_MISSION_PRESETS.map((p) => p.stopIds.join(","))).size, MARS_MISSION_PRESETS.length, "every preset has its own route");
const waypoints = MARS_MISSION_PRESETS.filter((p) => p.stops).flatMap((p) => p.stops!.slice(1).map((s) => s.xz.join(",")));
assert.equal(new Set(waypoints).size, waypoints.length, "custom preset waypoints are not shared");
const visits = MARS_MISSION_PRESETS.flatMap((p) => p.stopIds.slice(1));
assert.equal(new Set(visits).size, visits.length, "no two presets visit the same stop");
for (const id of Object.keys(SITES)) assert.ok(MARS_MISSION_PRESETS.some((p) => (p.siteId ?? DEFAULT_SITE) === id), `a preset uses ${id}`);
const startIds = [...sites.values()].map((s) => s.stops[0].id);
assert.equal(new Set(startIds).size, startIds.length, "sites do not share a start stop id");

for (const p of MARS_MISSION_PRESETS) {
  const site = siteOf(p);
  assert.ok(p.stopIds.length >= 2, `${p.id} needs a stop besides the start`);
  assert.equal(p.stopIds[0], site.stops[0].id, `${p.id} starts at its site's dataset start`);
  assert.equal(new Set(p.stopIds).size, p.stopIds.length, `${p.id} repeats a stop`);
  if (p.stops) assert.deepEqual(p.stops.map((s) => s.id), p.stopIds, `${p.id} stopIds follow its stops`);
  else for (const id of p.stopIds) assert.ok(site.byId.has(id), `${p.id} names unknown stop ${id}`);
  const route = p.stops ? p.stops.map((s, i) => (i === 0 ? site.byId.get(s.id)! : { ...s, sols: [] })) : p.stopIds.map((id) => site.byId.get(id)!);
  const ev = planMission({ grid: site.grid, stops: route, hourly: site.hourly, refElev: site.refElev }, p).modes[p.mode];
  assert.ok(ev.end, `${p.id} plans a route`);
  assert.notEqual(ev.verdict, "NO-GO", `${p.id} is not NO-GO`);
  assert.equal(p.distanceKm.toFixed(2), (ev.end.dist / 1000).toFixed(2), `${p.id} distance matches the engine`);
  assert.equal(p.durationMin, Math.round(ev.end.t), `${p.id} duration matches the engine`);
}

assert.equal(formatDuration(217), "3 h 37 min");
assert.equal(formatDuration(54), "0 h 54 min");
console.log(`mission presets: ${MARS_MISSION_PRESETS.length} routes across ${sites.size} sites match the engine`);
