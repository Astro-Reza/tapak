import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { planMission, type Stop } from "../engine/index.js";
import { DEFAULT_PRESET_ID, formatDuration, MARS_MISSION_PRESETS } from "./mission-presets.ts";

const pub = (p: string) => new URL(`../../public/data/${p}`, import.meta.url);
const app = JSON.parse(readFileSync(pub("app/app.json"), "utf8"));
const n = app.grid.rows * app.grid.cols;
const raw = new Float32Array(readFileSync(pub("app/grid.bin")).buffer.slice(0));
const grid = { ...app.grid, elev: raw.subarray(0, n), slope: raw.subarray(n, 2 * n), sky: raw.subarray(2 * n, 3 * n), rough: raw.subarray(3 * n) };
const wx = JSON.parse(readFileSync(pub("meda_weather.json"), "utf8"));
const elevs = app.stops.map((s: { elev: number }) => s.elev).sort((a: number, b: number) => a - b);
const byId = new Map<string, Stop>(app.stops.map((s: Stop) => [s.id, s]));
const start = app.stops[0].id;

assert.ok(MARS_MISSION_PRESETS.some((p) => p.id === DEFAULT_PRESET_ID));
assert.deepEqual(
  MARS_MISSION_PRESETS.find((p) => p.id === DEFAULT_PRESET_ID)!.stopIds,
  app.stops.map((s: { id: string }) => s.id),
  "default preset walks the dataset route",
);
assert.equal(new Set(MARS_MISSION_PRESETS.map((p) => p.stopIds.join(","))).size, MARS_MISSION_PRESETS.length, "every preset has its own route");
const waypoints = MARS_MISSION_PRESETS.filter((p) => p.stops).flatMap((p) => p.stops!.slice(1).map((s) => s.xz.join(",")));
assert.equal(new Set(waypoints).size, waypoints.length, "custom preset waypoints are not shared");
const visits = MARS_MISSION_PRESETS.flatMap((p) => p.stopIds.slice(1));
assert.equal(new Set(visits).size, visits.length, "no two presets visit the same stop");

for (const p of MARS_MISSION_PRESETS) {
  assert.ok(p.stopIds.length >= 2, `${p.id} needs a stop besides the start`);
  assert.equal(p.stopIds[0], start, `${p.id} starts at the dataset start`);
  assert.equal(new Set(p.stopIds).size, p.stopIds.length, `${p.id} repeats a stop`);
  if (p.stops) assert.deepEqual(p.stops.map((s) => s.id), p.stopIds, `${p.id} stopIds follow its stops`);
  else for (const id of p.stopIds) assert.ok(byId.has(id), `${p.id} names unknown stop ${id}`);
  const route = p.stops ? p.stops.map((s, i) => (i === 0 ? byId.get(s.id)! : { ...s, sols: [] })) : p.stopIds.map((id) => byId.get(id)!);
  const data = { grid, stops: route, hourly: wx.hourly, refElev: elevs[elevs.length >> 1] };
  const ev = planMission(data, p).modes[p.mode];
  assert.ok(ev.end, `${p.id} plans a route`);
  assert.equal(p.distanceKm.toFixed(2), (ev.end.dist / 1000).toFixed(2), `${p.id} distance matches the engine`);
  assert.equal(p.durationMin, Math.round(ev.end.t), `${p.id} duration matches the engine`);
}

assert.equal(formatDuration(217), "3 h 37 min");
assert.equal(formatDuration(54), "0 h 54 min");
console.log(`mission presets: ${MARS_MISSION_PRESETS.length} routes match the engine`);
