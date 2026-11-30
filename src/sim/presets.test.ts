import assert from "node:assert/strict";
import test from "node:test";

import { MARS_MISSION_PRESETS, type MissionPreset } from "../data/mission-presets.ts";
import { nextPresetId, parsePresets, restorePresets, withBuiltinRoutes } from "./presets.ts";

test("built-in presets round-trip through storage", () => {
  assert.deepEqual(parsePresets(JSON.stringify(MARS_MISSION_PRESETS)), MARS_MISSION_PRESETS);
});

test("a preset with custom stops round-trips", () => {
  const custom = { ...MARS_MISSION_PRESETS[0], id: "EVA-13", stops: [
    { id: "63_3564", xz: [1, 2], elev: -1800, lat: 18.4, lon: 77.2 },
    { id: "NEW1", xz: [3, 4], elev: -1810, lat: 18.5, lon: 77.3 },
  ] };
  assert.deepEqual(parsePresets(JSON.stringify([custom])), [custom]);
});

test("missing, broken or malformed storage is rejected", () => {
  assert.equal(parsePresets(null), null);
  assert.equal(parsePresets("{not json"), null);
  assert.equal(parsePresets(JSON.stringify({ id: "x" })), null);
  assert.equal(parsePresets(JSON.stringify([{ ...MARS_MISSION_PRESETS[0], mode: "fast" }])), null);
  assert.equal(parsePresets(JSON.stringify([MARS_MISSION_PRESETS[0], MARS_MISSION_PRESETS[0]])), null);
});

test("an empty saved list stays empty", () => {
  assert.deepEqual(parsePresets("[]"), []);
});

test("next preset id follows the highest EVA number", () => {
  assert.equal(nextPresetId(MARS_MISSION_PRESETS), "EVA-13");
  assert.equal(nextPresetId([]), "EVA-01");
});

test("presets saved before routes diverged pick up their built-in route", () => {
  const routed = MARS_MISSION_PRESETS.find((p) => p.stops)!;
  const stale: MissionPreset = { ...routed, stopIds: ["63_3564", "63_4462"], mode: "efficient" };
  delete stale.stops;
  const mine = { ...MARS_MISSION_PRESETS[0], id: "EVA-13" };
  const [upgraded, kept] = withBuiltinRoutes([stale, mine], MARS_MISSION_PRESETS);
  assert.deepEqual(upgraded.stops, routed.stops);
  assert.deepEqual(upgraded.stopIds, routed.stopIds);
  assert.equal(upgraded.mode, "efficient");
  assert.equal(kept, mine);
});

test("a built-in preset that already has its route is left alone", () => {
  const list = withBuiltinRoutes(MARS_MISSION_PRESETS, MARS_MISSION_PRESETS);
  list.forEach((p, i) => assert.equal(p, MARS_MISSION_PRESETS[i]));
});

test("a preset at another site keeps its site through storage, an unknown site is rejected", () => {
  const gale = MARS_MISSION_PRESETS.find((p) => p.siteId === "gale")!;
  assert.deepEqual(parsePresets(JSON.stringify([gale])), [gale]);
  assert.equal(parsePresets(JSON.stringify([{ ...gale, siteId: "olympus" }])), null);
});

test("presets saved under the old key gain the new built-ins once", () => {
  const mine = { ...MARS_MISSION_PRESETS[0], id: "EVA-13" };
  const old = [MARS_MISSION_PRESETS[0], mine];
  const restored = restorePresets(null, JSON.stringify(old), MARS_MISSION_PRESETS);
  assert.deepEqual(restored.slice(0, 2), old);
  assert.deepEqual(restored.slice(2).map((p) => p.id), MARS_MISSION_PRESETS.slice(1).map((p) => p.id));
  const current = JSON.stringify(restored.filter((p) => p.siteId !== "gale"));
  assert.ok(restorePresets(current, JSON.stringify(old), MARS_MISSION_PRESETS).every((p) => p.siteId !== "gale"));
  assert.equal(restorePresets(null, null, MARS_MISSION_PRESETS), MARS_MISSION_PRESETS);
});
