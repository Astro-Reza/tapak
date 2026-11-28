import { profile, stationLpm, reserveL, verdictOf, DAYLIGHT, MARS_HOUR_MIN, POLICY_PROFILES } from '../index.js';
import type {
  Band, Draw, Env, Evaluation, Failure, MissionOptions, PathPoint, PolicyId, ProfileSample, ReturnField, Risk, Suit, UncertaintySpec,
} from '../index.js';

export const UNCERTAINTY: UncertaintySpec = {
  kSuitSigma: 0.10, gravitySigma: 0.08, suitKg: [40, 60], speedSigma: 5, dwell: [0.8, 1.2],
  slopeBiasSigma: 1, slopeSigma: 1.5, weather: true,
};
export const NO_UNCERTAINTY: UncertaintySpec = {
  kSuitSigma: 0, gravitySigma: 0, suitKg: null, speedSigma: 0, dwell: [1, 1],
  slopeBiasSigma: 0, slopeSigma: 0, weather: false,
};
export const SAMPLES = 500;
export const DEFAULT_SEED = 1;
export const P_GO_CAUTION = 0.95;
export const FAILURES: Failure[] = ['walkback', 'evaLimit', 'daylight', 'distance'];
export const FAILURE_TEXT: Record<Failure, string> = {
  walkback: 'walk-back reserve', evaLimit: 'EVA time limit', daylight: 'daylight window', distance: 'walk-back distance',
};

export function hash32(...xs: number[]): number {
  let h = 0x811c9dc5;
  for (const x of xs) {
    h = Math.imul(h ^ (x | 0), 0x01000193);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  }
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const unit = (h: number) => (h + 0.5) / 4294967296;
const gauss = (u1: number, u2: number) => Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
export const cellNormal = (seed: number, k: number, cell: number) => gauss(unit(hash32(seed, k, cell, 1)), unit(hash32(seed, k, cell, 2)));

export function drawSample(spec: UncertaintySpec, s: Suit, seed: number, k: number): Draw {
  const rand = mulberry32(hash32(seed, k));
  const normal = () => gauss(1 - rand(), rand());
  const between = ([lo, hi]: [number, number]) => lo + rand() * (hi - lo);
  const kMul = Math.exp(spec.kSuitSigma * normal()), gMul = 1 + spec.gravitySigma * normal();
  const suitKg = spec.suitKg ? between(spec.suitKg) : s.suitKg;
  const walkSpeed = Math.max(0.5 * s.walkSpeed, s.walkSpeed + spec.speedSigma * normal());
  const dwellMul = between(spec.dwell), slopeBias = spec.slopeBiasSigma * normal();
  const wxQ = spec.weather ? rand() : 0.5;
  return {
    k, slopeBias, slopeSigma: spec.slopeSigma, dwellMul, wxQ,
    s: { ...s, kSuit: (s.kSuit ?? 1) * kMul, gScale: (s.gScale ?? 1) * gMul, suitKg, walkSpeed },
  };
}

export function perturbPath(path: PathPoint[], d: Draw, seed: number): PathPoint[] {
  return path.map((p) => ({
    ...p,
    slope: Math.max(0, p.slope + d.slopeBias + (d.slopeSigma ? d.slopeSigma * cellNormal(seed, d.k, p.cell) : 0)),
    ...(p.dwell ? { dwell: p.dwell * d.dwellMul } : {}),
  }));
}

export function percentile(sorted: ArrayLike<number>, q: number): number {
  if (!sorted.length) return NaN;
  const x = q * (sorted.length - 1), i = Math.floor(x), f = x - i;
  return i + 1 < sorted.length ? sorted[i] + f * (sorted[i + 1] - sorted[i]) : sorted[i];
}

const band = (xs: number[]): Band => {
  const v = Float64Array.from(xs).sort();
  return { p10: percentile(v, 0.1), p50: percentile(v, 0.5), p90: percentile(v, 0.9) };
};

const walkO2 = (prof: ProfileSample[], s: Suit) => prof[prof.length - 1].o2 - prof.reduce((t, p) => t + (p.dwell || 0), 0) * stationLpm(s);

export interface Outcome { go: boolean; fail: Failure[]; evaMin: number; o2LeftL: number; marginL: number; doseMSv: number }

export function sampleOutcome(prof: ProfileSample[], nominalWalkL: number, field: ReturnField, s: Suit, env: Env | null, distanceOk = true): Outcome {
  const end = prof[prof.length - 1], ratio = nominalWalkL > 0 ? walkO2(prof, s) / nominalWalkL : 1;
  let margin = Infinity;
  for (const p of prof) margin = Math.min(margin, s.o2CapacityL - p.o2 - ratio * field.cost[p.cell] - reserveL(s));
  const fail: Failure[] = [];
  if (!(margin >= 0)) fail.push('walkback');
  if (end.t > s.evaLimitMin) fail.push('evaLimit');
  if (env) {
    const t0 = env.startLmst, t1 = t0 + end.t / MARS_HOUR_MIN;
    if (t0 < DAYLIGHT[0] || t1 > DAYLIGHT[1]) fail.push('daylight');
  }
  if (!distanceOk) fail.push('distance');
  return { go: fail.length === 0, fail, evaMin: end.t, o2LeftL: s.o2CapacityL - end.o2, marginL: margin, doseMSv: end.dose };
}

export interface RiskInputs { s: Suit; env: Env | null; field: ReturnField; model?: string | null; distanceOk?: boolean }
export interface RiskOptions { n?: number; seed?: number; spec?: UncertaintySpec }

export function evaluateUncertainty(ev: Evaluation, inputs: RiskInputs, opts: RiskOptions = {}): Risk | null {
  const { s, env, field, model = null, distanceOk = true } = inputs;
  const { n = SAMPLES, seed = DEFAULT_SEED, spec = UNCERTAINTY } = opts;
  if (!ev.prof || !ev.plan?.path) return null;
  const nominalWalkL = walkO2(ev.prof, s), path = ev.plan.path;
  const evaMin: number[] = [], o2LeftL: number[] = [], marginL: number[] = [], doseMSv: number[] = [];
  const fail: Record<Failure, number> = { walkback: 0, evaLimit: 0, daylight: 0, distance: 0 };
  let go = 0;
  for (let k = 0; k < n; k++) {
    const d = drawSample(spec, s, seed, k);
    const envK = env ? { ...env, wxQ: d.wxQ } : null;
    const prof = profile(perturbPath(path, d, seed), d.s, envK, model);
    const o = sampleOutcome(prof, nominalWalkL, field, d.s, envK, distanceOk);
    if (o.go) go++;
    for (const f of o.fail) fail[f]++;
    evaMin.push(o.evaMin); o2LeftL.push(o.o2LeftL); marginL.push(o.marginL); doseMSv.push(o.doseMSv);
  }
  const top = FAILURES.reduce<Failure | null>((b, f) => (fail[f] > (b ? fail[b] : 0) ? f : b), null);
  return {
    n, seed, pGo: go / n, fail, top,
    bands: { evaMin: band(evaMin), o2LeftL: band(o2LeftL), marginL: band(marginL), doseMSv: band(doseMSv) },
  };
}

export function riskCaution(risk: Risk | null): string | null {
  if (!risk || risk.pGo >= P_GO_CAUTION) return null;
  const why = risk.top ? ` Most failures: ${FAILURE_TEXT[risk.top]}.` : '';
  return `Only ${Math.round(risk.pGo * 100)}% of ${risk.n} uncertainty samples are GO, under the ${Math.round(P_GO_CAUTION * 100)}% target.${why}`;
}

export interface RiskContext { s: Suit; env: Env | null; field: ReturnField; model: string | null; capKm: number | null; seed: number; n: number; spec: UncertaintySpec }

export function riskContext(c: { s: Suit; env: Env | null; field: ReturnField; model: string | null; policyId?: PolicyId; opts: MissionOptions }): RiskContext {
  return {
    s: c.s, env: c.env, field: c.field, model: c.model, capKm: POLICY_PROFILES[c.policyId ?? 'engine'].params.walkbackMaxKm,
    seed: c.opts.seed ?? DEFAULT_SEED, n: c.opts.samples ?? SAMPLES, spec: UNCERTAINTY,
  };
}

export function withRisk(ev: Evaluation, c: RiskContext): Evaluation {
  const distanceOk = c.capKm == null || ev.maxFromStartKm <= c.capKm;
  const risk = evaluateUncertainty(ev, { s: c.s, env: c.env, field: c.field, model: c.model, distanceOk }, { n: c.n, seed: c.seed, spec: c.spec });
  const note = ev.reasons.length ? null : riskCaution(risk);
  const cautions = note ? [...ev.cautions, note] : ev.cautions;
  return { ...ev, cautions, verdict: verdictOf(ev.reasons, cautions), risk };
}
