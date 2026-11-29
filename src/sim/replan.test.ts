import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { planMission } from "../engine/index.js";
import { replanFrom } from "./replan.ts";
import { arrivalIndices } from "./stops.ts";

const pub = (p: string) => new URL(`../../public/data/${p}`, import.meta.url);
const app = JSON.parse(readFileSync(pub("app/app.json"), "utf8"));
const n = app.grid.rows * app.grid.cols;
const raw = new Float32Array(readFileSync(pub("app/grid.bin")).buffer.slice(0));
const grid = { ...app.grid, elev: raw.subarray(0, n), slope: raw.subarray(n, 2 * n), sky: raw.subarray(2 * n, 3 * n), rough: raw.subarray(3 * n) };
const wx = JSON.parse(readFileSync(pub("meda_weather.json"), "utf8"));
const elevs = app.stops.map((s: { elev: number }) => s.elev).sort((a: number, b: number) => a - b);
const base = { grid, hourly: wx.hourly, refElev: elevs[elevs.length >> 1], terrain: app.terrain, credits: [] };
const settings = { scienceId: "app-60kg", policyId: "engine", startLmst: 9, kSuit: 1, modelKey: "acsmScaled" } as const;
const plan = (stops: typeof app.stops) => planMission({ ...base, stops } as never, settings as never).modes.efficient;
const ll = (): [number, number] => [18.46, 77.27];
const ev = plan(app.stops);
const prof = ev.prof!;
const arr = arrivalIndices(ev);
const midLeg2 = prof[Math.round((arr[1] + arr[2]) / 2)];
const T = midLeg2.t;

const samePrefix = (a: typeof prof, b: typeof prof, upto: number) => {
  for (let k = 0; k <= upto; k++) assert.equal(a[k].cell, b[k].cell, `cell ${k}`);
  assert.ok(Math.abs(a[upto].t - b[upto].t) < 1e-6, "same time at the turn-back point");
};

test("return now mid-leg keeps the walked path and heads home from there", () => {
  const r = replanFrom(app.stops, ev, T, "return", ll);
  assert.ok("stops" in r);
  assert.deepEqual(r.stops.map((s) => s.id), [app.stops[0].id, app.stops[1].id, "TURN1"]);
  const next = plan(r.stops);
  samePrefix(prof, next.prof!, prof.indexOf(midLeg2));
  assert.ok(next.end!.t < ev.end!.t && next.end!.dist < ev.end!.dist);
});

test("skip next stop mid-leg drops the stop being walked to", () => {
  const r = replanFrom(app.stops, ev, T, "skip", ll);
  assert.ok("stops" in r);
  assert.deepEqual(r.stops.map((s) => s.id), [app.stops[0].id, app.stops[1].id, "TURN1", ...app.stops.slice(3).map((s: { id: string }) => s.id)]);
  samePrefix(prof, plan(r.stops).prof!, prof.indexOf(midLeg2));
});

test("return now while at a stop cuts that stop's dwell short", () => {
  const at = prof[arr[2]];
  const r = replanFrom(app.stops, ev, at.t - (at.dwell ?? 0) + 10, "return", ll);
  assert.ok("stops" in r);
  assert.equal(r.stops.length, 3);
  assert.equal(r.stops[2].dwellMin, 10);
});

test("nothing to do at the start, after the last stop, or with no stops left", () => {
  assert.ok("error" in replanFrom(app.stops, ev, 0, "return", ll));
  assert.ok("error" in replanFrom(app.stops, ev, ev.end!.t, "return", ll));
  assert.ok("error" in replanFrom(app.stops, ev, ev.end!.t, "skip", ll));
});
