import assert from "node:assert/strict";
import test from "node:test";

import { batteryPct, heartRate, HR_MAX, HR_REST, linkBars } from "./suit-model.ts";

test("heart rate follows oxygen use and stays in range", () => {
  assert.equal(heartRate(0, 80), HR_REST);
  assert.equal(heartRate(10, 80), HR_MAX);
  assert.ok(heartRate(1.2, 80) > heartRate(0.6, 80));
  assert.ok(heartRate(0.56, 80) > HR_REST && heartRate(0.56, 80) < 100);
});

test("battery drains linearly over the rated life", () => {
  assert.equal(batteryPct(0), 100);
  assert.equal(batteryPct(240), 50);
  assert.equal(batteryPct(600), 0);
});

test("signal reflects the relay and how fresh the suit status is", () => {
  assert.equal(linkBars(false, 5, 5).bars, 1);
  assert.equal(linkBars(true, null, 5).bars, 3);
  assert.equal(linkBars(true, 10, 5).bars, 4);
  assert.equal(linkBars(true, 600, 5).bars, 2);
});
