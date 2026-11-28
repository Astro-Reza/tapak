import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { blend, decodePlan, encodePlan, findPath, MODEL_NAMES, oxygen, profile, SUIT, validatePlan } from './index.js';
import type { Grid, ModelKey, Recipe } from './index.js';

type Rand = () => number;

const mulberry32 = (seed: number): Rand => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (rand: Rand, lo: number, hi: number) => lo + rand() * (hi - lo);
const pick = <T>(rand: Rand, list: readonly T[]): T => list[Math.floor(rand() * list.length)];

const app = JSON.parse(readFileSync(new URL('../../public/data/app/app.json', import.meta.url), 'utf8'));
const buf = readFileSync(new URL('../../public/data/app/grid.bin', import.meta.url));
const n = app.grid.rows * app.grid.cols;
const f = new Float32Array(buf.buffer, buf.byteOffset, 4 * n);
const g: Grid = { ...app.grid, elev: f.subarray(0, n), slope: f.subarray(n, 2 * n), sky: f.subarray(2 * n, 3 * n), rough: f.subarray(3 * n) };

test('cost weights always sum to one and stay non-negative', () => {
  const rand = mulberry32(1);
  for (let i = 0; i < 500; i++) {
    const w = blend(between(rand, -2, 3));
    assert.ok(w.alpha >= 0 && w.beta >= 0 && w.delta >= 0);
    assert.ok(Math.abs(w.alpha + w.beta + w.delta - 1) < 1e-9);
  }
});

test('oxygen use is non-negative, linear in time and monotone in power', () => {
  const rand = mulberry32(2);
  for (let i = 0; i < 500; i++) {
    const power = between(rand, 0, 800);
    const time = between(rand, 1, 7200);
    const base = oxygen(power, time).o2L;
    assert.ok(base >= 0);
    assert.ok(Math.abs(oxygen(power, 2 * time).o2L - 2 * base) < 1e-9 * Math.max(1, base));
    assert.ok(oxygen(power + 10, time).o2L >= base);
  }
});

test('a valid plan survives encode and decode unchanged', () => {
  const rand = mulberry32(3);
  for (let i = 0; i < 300; i++) {
    const plan: Recipe = {
      v: 1,
      mode: pick(rand, ['efficient', 'balanced', 'safest', 'slider'] as const),
      sliderT: rand(),
      modelKey: pick(rand, Object.keys(MODEL_NAMES) as ModelKey[]),
      startLmst: Math.floor(between(rand, 0, 24)),
      kSuit: between(rand, 0.5, 2),
      o2CapacityL: between(rand, 50, 2000),
      summary: rand() < 0.5 ? null : { km: between(rand, 0, 100), o2L: between(rand, 0, 5000) },
    };
    assert.deepEqual(decodePlan(encodePlan(plan)), validatePlan(plan));
  }
});

test('a plan with any field out of range is rejected', () => {
  const base = { v: 1 as const, mode: 'balanced', sliderT: 0.5, modelKey: 'acsmScaled', startLmst: 9, kSuit: 1, o2CapacityL: 500, summary: null };
  const rand = mulberry32(4);
  const broken: Record<string, () => unknown>[] = [
    { sliderT: () => between(rand, 1.01, 5) },
    { sliderT: () => -between(rand, 0.01, 5) },
    { kSuit: () => between(rand, 2.01, 9) },
    { kSuit: () => between(rand, -3, 0.49) },
    { o2CapacityL: () => between(rand, 2000.5, 9000) },
    { startLmst: () => between(rand, 24, 99) },
    { mode: () => 'fastest' },
    { v: () => 2 },
  ];
  for (let i = 0; i < 200; i++) {
    const [[key, make]] = Object.entries(pick(rand, broken));
    assert.throws(() => validatePlan({ ...base, [key]: make() }), key);
  }
});

test('routes between stops are connected, stay under the slope limit and never beat a straight line', () => {
  const [cw, ch] = g.cell;
  const maxStep = Math.hypot(cw, ch) * 1.001;
  for (const from of app.stops) {
    for (const to of app.stops) {
      if (from === to) continue;
      const path = findPath(g, from.xz, to.xz);
      assert.ok(path.length > 1);
      assert.ok(Math.hypot(path[0].x - from.xz[0], path[0].z - from.xz[1]) <= maxStep);
      assert.ok(Math.hypot(path[path.length - 1].x - to.xz[0], path[path.length - 1].z - to.xz[1]) <= maxStep);
      let length = 0;
      for (let i = 1; i < path.length; i++) {
        const step = Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
        assert.ok(step <= maxStep, 'consecutive points are neighbours');
        length += step;
      }
      for (const point of path.slice(1, -1)) assert.ok(point.slope <= SUIT.maxSlopeDeg + 1e-6);
      assert.ok(length >= Math.hypot(to.xz[0] - from.xz[0], to.xz[1] - from.xz[1]) * 0.97);
    }
  }
});

test('time, oxygen, distance and dose only ever grow along a route', () => {
  const [from, to] = [app.stops[0], app.stops[2]];
  const rows = profile(findPath(g, from.xz, to.xz));
  for (const key of ['t', 'o2', 'dist', 'dose'] as const) {
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i][key] >= rows[i - 1][key], `${key} at ${i}`);
  }
});
