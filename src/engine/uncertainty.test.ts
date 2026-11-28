import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  evaluateUncertainty, drawSample, perturbPath, percentile, riskCaution, mulberry32, hash32, weatherAt, planMission,
  withRisk, riskContext, UNCERTAINTY, NO_UNCERTAINTY, P_GO_CAUTION, FAILURES, SUIT,
} from './index.js';
import type { Failure, Risk } from './index.js';

const pub = (p: string) => new URL(`../../public/data/${p}`, import.meta.url);
const app = JSON.parse(readFileSync(pub('app/app.json'), 'utf8'));
const buf = readFileSync(pub('app/grid.bin'));
const n = app.grid.rows * app.grid.cols;
const f = new Float32Array(buf.buffer, buf.byteOffset, 4 * n);
const grid = { ...app.grid, elev: f.subarray(0, n), slope: f.subarray(n, 2 * n), sky: f.subarray(2 * n, 3 * n), rough: f.subarray(3 * n) };
const hourly = JSON.parse(readFileSync(pub('meda_weather.json'), 'utf8')).hourly;
const data = { grid, stops: app.stops, hourly, refElev: app.stops[0].elev };

const result = planMission(data, { samples: 40 });
const ev = result.modes.balanced;
const ctx = { s: result.s, env: result.env, field: result.field };
const N = 60;
const end = ev.end!, wb = ev.wb!;
type Opts = Parameters<typeof evaluateUncertainty>[2];
const run = (c: typeof ctx, o: Opts): Risk => {
  const r = evaluateUncertainty(ev, c, o);
  assert.ok(r);
  return r;
};
const fakeRisk = (pGo: number, top: Failure | null): Risk => ({
  n: 10, seed: 1, pGo, top, fail: { walkback: 0, evaLimit: 0, daylight: 0, distance: 0 },
  bands: { evaMin: { p10: 0, p50: 0, p90: 0 }, o2LeftL: { p10: 0, p50: 0, p90: 0 }, marginL: { p10: 0, p50: 0, p90: 0 }, doseMSv: { p10: 0, p50: 0, p90: 0 } },
});

test('zero spread collapses every sample onto the deterministic plan', () => {
  const r = run(ctx, { n: 20, spec: NO_UNCERTAINTY });
  for (const b of Object.values(r.bands)) assert.ok(b.p10 === b.p50 && b.p50 === b.p90);
  assert.equal(r.bands.evaMin.p50, end.t);
  assert.equal(r.bands.o2LeftL.p50, result.s.o2CapacityL - end.o2);
  assert.ok(Math.abs(r.bands.marginL.p50 - wb.minMarginL) < 1e-9);
  assert.equal(r.bands.doseMSv.p50, end.dose);
  assert.equal(r.pGo, ev.reasons.length ? 0 : 1);
});

test('the same seed gives identical output and another seed differs', () => {
  const a = run(ctx, { n: N, seed: 7 });
  assert.deepEqual(run(ctx, { n: N, seed: 7 }), a);
  assert.notDeepEqual(run(ctx, { n: N, seed: 8 }).bands, a.bands);
});

test('percentile bands are ordered and the probability of GO is a fraction', () => {
  const rand = mulberry32(3);
  for (let i = 0; i < 6; i++) {
    const spec = { ...UNCERTAINTY, kSuitSigma: rand() * 0.4, slopeSigma: rand() * 4, speedSigma: rand() * 10 };
    const r = run(ctx, { n: 30, seed: i + 1, spec });
    for (const b of Object.values(r.bands)) assert.ok(b.p10 <= b.p50 && b.p50 <= b.p90);
    assert.ok(r.pGo >= 0 && r.pGo <= 1 && Number.isInteger(r.pGo * r.n));
  }
});

test('more oxygen never lowers the probability of GO', () => {
  let last = -1;
  for (const cap of [120, 150, 180, 220, 300, 378]) {
    const r = run({ ...ctx, s: { ...ctx.s, o2CapacityL: cap } }, { n: N, seed: 2 });
    assert.ok(r.pGo >= last, `capacity ${cap}`);
    last = r.pGo;
  }
});

test('every non-GO sample is counted under at least one failure', () => {
  for (const cap of [140, 170, 200]) {
    const r = run({ ...ctx, s: { ...ctx.s, o2CapacityL: cap } }, { n: N, seed: 4 });
    const failed = Math.round((1 - r.pGo) * r.n), counted = FAILURES.reduce((t, k) => t + r.fail[k], 0);
    assert.ok(counted >= failed);
    if (r.pGo > 0 && r.pGo < 1) assert.ok(r.top && r.fail[r.top] > 0);
    if (r.pGo === 1) assert.equal(r.top, null);
  }
});

test('samples are deterministic and per-cell slope noise ignores path order', () => {
  const a = drawSample(UNCERTAINTY, SUIT, 5, 9), b = drawSample(UNCERTAINTY, SUIT, 5, 9);
  assert.deepEqual(a, b);
  const path = ev.plan.path.slice(0, 50);
  const fwd = perturbPath(path, a, 5), rev = perturbPath([...path].reverse(), a, 5).reverse();
  assert.deepEqual(fwd.map((p) => p.slope), rev.map((p) => p.slope));
  assert.ok(fwd.every((p) => p.slope >= 0));
  assert.equal(hash32(1, 2, 3), hash32(1, 2, 3));
  assert.notEqual(hash32(1, 2, 3), hash32(1, 3, 2));
});

test('percentile interpolates inside the sorted range', () => {
  const rand = mulberry32(11);
  for (let i = 0; i < 200; i++) {
    const v = Float64Array.from({ length: 1 + Math.floor(rand() * 30) }, () => rand() * 100).sort();
    const q = rand(), p = percentile(v, q);
    assert.ok(p >= v[0] && p <= v[v.length - 1]);
    assert.ok(percentile(v, Math.min(1, q + 0.1)) >= p);
  }
});

test('weather quantile 0.5 is the median and the quantile is monotone', () => {
  for (let h = 0; h < 24; h += 0.5) {
    assert.deepEqual(weatherAt(hourly, h, 0.5), weatherAt(hourly, h));
    const lo = weatherAt(hourly, h, 0).groundK ?? NaN, mid = weatherAt(hourly, h, 0.5).groundK ?? NaN, hi = weatherAt(hourly, h, 1).groundK ?? NaN;
    assert.ok(lo <= mid && mid <= hi);
  }
});

test('a deterministic GO becomes CAUTION when the probability of GO is under the target', () => {
  assert.equal(riskCaution(fakeRisk(P_GO_CAUTION, null)), null);
  assert.match(riskCaution(fakeRisk(0.5, 'walkback')) ?? '', /50% of 10/);
  const base = { ...ev, reasons: [], cautions: [], verdict: 'GO' as const };
  const uq = (o2CapacityL: number) => riskContext({ ...ctx, s: { ...ctx.s, o2CapacityL }, model: null, opts: { samples: N } });
  const out = withRisk(base, uq(150));
  assert.ok(out.risk!.pGo < P_GO_CAUTION);
  assert.equal(out.verdict, 'CAUTION');
  const sure = withRisk(base, uq(2000));
  assert.equal(sure.risk!.pGo, 1);
  assert.equal(sure.verdict, 'GO');
  assert.ok(!sure.cautions.some((c) => /uncertainty samples/.test(c)));
});
