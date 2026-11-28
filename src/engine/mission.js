import { returnField } from './models/returnfield.js';
import { makeCost, PRESETS, blend } from './models/cost.js';
import { evaluatePlan } from './models/evaluate.js';
import { POLICY_PROFILES, suitFor } from './profiles.js';
import { riskContext, withRisk } from './models/uncertainty.ts';

export const MODES = ['efficient', 'balanced', 'safest'];

export function planMission(data, opts = {}) {
  const { scienceId, policyId, startLmst = 9, kSuit = 1, modelKey = 'acsmScaled', o2CapacityL } = opts;
  const extra = { kSuit };
  if (o2CapacityL) extra.o2CapacityL = o2CapacityL;
  const s = suitFor(scienceId, policyId, extra);
  const model = modelKey === 'acsmScaled' ? null : modelKey;
  const env = { hourly: data.hourly, startLmst, refElev: data.refElev };
  const field = returnField(data.grid, data.stops[0].xz, s, model);
  const judge = makeCost(data.grid, { weights: PRESETS.balanced, model: modelKey, s });
  const ctx = { grid: data.grid, stops: data.stops, env, field, judge, model, s };
  const uq = riskContext({ s, env, field, model, policyId, opts });
  const modes = {};
  for (const m of MODES) modes[m] = withRisk(withVerdict(evaluatePlan(PRESETS[m], ctx), data, s, policyId), uq);
  return { s, env, field, modes, seed: uq.seed, policy: POLICY_PROFILES[policyId ?? 'engine'],
    planSlider: (t) => withRisk(withVerdict(evaluatePlan(blend(t), ctx), data, s, policyId), uq) };
}

export function verdictOf(reasons, cautions) {
  return reasons.length ? 'NO-GO' : cautions.length ? 'CAUTION' : 'GO';
}

export function withVerdict(ev, data, s, policyId = 'engine') {
  const reasons = [...ev.reasons], cautions = [...(ev.cautions ?? [])];
  const cap = POLICY_PROFILES[policyId]?.params.walkbackMaxKm;
  let maxFromStartKm = 0, maxSlope = 0;
  if (ev.prof) {
    const [x0, z0] = data.stops[0].xz;
    for (const p of ev.prof) {
      maxFromStartKm = Math.max(maxFromStartKm, Math.hypot(p.x - x0, p.z - z0) / 1000);
      maxSlope = Math.max(maxSlope, p.slope);
    }
    if (cap != null && maxFromStartKm > cap) reasons.push(`Route goes ${maxFromStartKm.toFixed(2)} km from the start, over the ${cap} km walk-back distance.`);
    if (maxSlope > s.cautionSlopeDeg) cautions.push(`Slope up to ${maxSlope.toFixed(1)}° on the route, above the ${s.cautionSlopeDeg}° caution level (limit ${s.maxSlopeDeg}°).`);
  }
  return { ...ev, reasons, cautions, go: reasons.length === 0, verdict: verdictOf(reasons, cautions), maxFromStartKm, maxSlope };
}
