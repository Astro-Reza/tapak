import assert from "node:assert/strict";
import { test } from "node:test";

import { bandSpan, mostRobust, pct, riskRows, riskSummary, riskTone } from "./risk.ts";
import { SUIT, type Evaluation, type Failure, type Mode, type Risk } from "../../engine/index.js";

const band = (p10: number, p50: number, p90: number) => ({ p10, p50, p90 });
const risk = (pGo: number, top: Failure | null = null): Risk => ({
  n: 200, seed: 1, pGo, top, fail: { walkback: top === "walkback" ? 10 : 0, evaLimit: 0, daylight: 0, distance: 0 },
  bands: { evaMin: band(190, 250, 300), o2LeftL: band(200, 230, 260), marginL: band(150, 175, 205), doseMSv: band(0.1, 0.12, 0.14) },
});
const ev = (pGo: number) => ({ risk: risk(pGo) }) as unknown as Evaluation;

test("rows format each band in its unit", () => {
  const [time, o2] = riskRows(risk(1), SUIT);
  assert.equal(time.fmt(time.band.p50), "4:10");
  assert.equal(o2.fmt(o2.band.p10), "200");
  assert.equal(time.max, SUIT.evaLimitMin);
});

test("tone and summary follow the probability of GO", () => {
  assert.equal(riskTone(risk(1)), "safe");
  assert.equal(riskTone(risk(0.9)), "caution");
  assert.equal(riskTone(risk(0.3)), "danger");
  assert.equal(riskSummary(risk(1)), "All 200 samples GO");
  assert.equal(riskSummary(risk(0.95, "walkback")), "10 of 200 samples fail, mostly on the walk-back reserve");
  assert.equal(pct(0.987), "99%");
});

test("the most robust mode wins and ties keep the current mode", () => {
  const modes: Record<Mode, Evaluation> = { efficient: ev(0.8), balanced: ev(0.9), safest: ev(0.9) };
  assert.equal(mostRobust(modes, "efficient"), "balanced");
  assert.equal(mostRobust(modes, "safest"), "safest");
});

test("band spans stay inside the track", () => {
  for (const [lo, hi] of [[0, 100], [180, 320], [5, 5]]) {
    const s = bandSpan(band(190, 250, 300), lo, hi);
    assert.ok(s.left >= 0 && s.left + s.width <= 101 && s.mid >= 0 && s.mid <= 100);
  }
});
