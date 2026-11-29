import assert from "node:assert/strict";
import test from "node:test";

import { MARS_MISSION_PRESETS } from "../data/mission-presets.ts";
import { nextPresetId, parsePresets } from "./presets.ts";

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
