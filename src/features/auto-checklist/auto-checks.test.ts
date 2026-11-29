import assert from "node:assert/strict";
import test from "node:test";

import { PRE_EVA_BLOCKS } from "../../data/eva-checklist.ts";
import { autoChecks, withAuto } from "./auto-checks.ts";

const idOf = (title: string) => PRE_EVA_BLOCKS.flatMap((b) => b.items).find((i) => i.title === title)!.id;
const prof = [
  { x: 0, y: 0, z: 0, dist: 0, t: 0, slope: 0 },
  { x: 1, y: 40, z: 0, dist: 600, t: 100, slope: 12 },
  { x: 0, y: 10, z: 0, dist: 1330, t: 217, slope: 18.8 },
];
const result = { s: { maxSlopeDeg: 20, evaLimitMin: 360 }, env: { startLmst: 9 }, policy: { params: { walkbackMaxKm: null } } };
const ev = (over: object) => ({ prof, end: prof[2], maxSlope: 18.8, maxFromStartKm: 0.4, wb: { ok: true, minMarginL: 193, worstIdx: 0 }, verdict: "GO", reasons: [], cautions: [], ...over });
const run = (over: object = {}) => autoChecks(PRE_EVA_BLOCKS, ev(over) as never, result as never);

test("a plan inside every limit passes the four auto items", () => {
  const a = run();
  for (const t of ["Route geometry", "Walkback limit", "Marswalk verdict", "Turn-back time"]) assert.equal(a[idOf(t)].state, "pass", t);
  assert.match(a[idOf("Route geometry")].note, /1\.33 km · \+40 m · max 18\.8° ≤ 20°/);
  assert.match(a[idOf("Turn-back time")].note, /of 6:00 cap · 143 min spare/);
});

test("limits that are broken fail", () => {
  assert.equal(run({ maxSlope: 22 })[idOf("Route geometry")].state, "fail");
  assert.equal(run({ maxFromStartKm: 12 })[idOf("Walkback limit")].state, "fail");
  assert.equal(run({ wb: { ok: false, minMarginL: -5, worstIdx: 1 } })[idOf("Walkback limit")].state, "fail");
  assert.equal(run({ end: { ...prof[2], t: 400 } })[idOf("Turn-back time")].state, "fail");
  assert.equal(run({ verdict: "NO-GO", reasons: ["O2 short"] })[idOf("Marswalk verdict")].state, "fail");
});

test("a CAUTION verdict is left for the crew to accept", () => {
  assert.equal(run({ verdict: "CAUTION", cautions: ["slope"] })[idOf("Marswalk verdict")].state, "review");
});

test("no plan means no auto items", () => {
  assert.deepEqual(autoChecks(PRE_EVA_BLOCKS, null, null), {});
});

test("auto results override manual ticks except items under review", () => {
  const geo = idOf("Route geometry"), verdict = idOf("Marswalk verdict"), crew = "pre-1.8";
  const auto = { [geo]: { state: "fail" as const, note: "" }, [verdict]: { state: "review" as const, note: "" }, x: { state: "pass" as const, note: "" } };
  assert.deepEqual([...withAuto(new Set([geo, verdict, crew]), auto)].sort(), [crew, verdict, "x"].sort());
});
