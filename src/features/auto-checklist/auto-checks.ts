import type { Evaluation, MissionResult } from "../../engine/index.js";
import type { ChecklistBlock } from "../../data/eva-checklist.ts";

export type AutoState = "pass" | "fail" | "review";
export type AutoCheck = { state: AutoState; note: string };
export type AutoChecks = Record<string, AutoCheck>;

const APOLLO_WALKBACK_KM = 10;
const MARS_HOUR_MIN = 61.65;
const fmtHM = (min: number) => `${Math.floor(min / 60)}:${String(Math.floor(min % 60)).padStart(2, "0")}`;
const fmtLmst = (h: number) => {
  const x = ((h % 24) + 24) % 24;
  return `${String(Math.floor(x)).padStart(2, "0")}:${String(Math.floor((x % 1) * 60)).padStart(2, "0")}`;
};

type Rule = (ev: Evaluation, result: MissionResult) => AutoCheck | null;

const RULES: Record<string, Rule> = {
  "Route geometry": (ev, { s }) => {
    if (!ev.prof || !ev.end) return null;
    let climb = 0;
    for (let k = 1; k < ev.prof.length; k++) climb += Math.max(0, ev.prof[k].y - ev.prof[k - 1].y);
    const ok = ev.maxSlope <= s.maxSlopeDeg;
    return {
      state: ok ? "pass" : "fail",
      note: `${(ev.end.dist / 1000).toFixed(2)} km · +${Math.round(climb)} m · max ${ev.maxSlope.toFixed(1)}° ${ok ? "≤" : ">"} ${s.maxSlopeDeg}° limit`,
    };
  },
  "Walkback limit": (ev, result) => {
    const limit = result.policy.params.walkbackMaxKm ?? APOLLO_WALKBACK_KM;
    const far = ev.maxFromStartKm <= limit;
    const o2 = ev.wb ? ev.wb.ok : true;
    const margin = ev.wb ? ` · walk-back O₂ margin ${Math.round(ev.wb.minMarginL)} L` : "";
    return {
      state: far && o2 ? "pass" : "fail",
      note: `Farthest point ${ev.maxFromStartKm.toFixed(2)} km from start ${far ? "≤" : ">"} ${limit} km${margin}`,
    };
  },
  "Marswalk verdict": (ev) =>
    ev.verdict === "GO"
      ? { state: "pass", note: "Verdict GO" }
      : ev.verdict === "CAUTION"
        ? { state: "review", note: `Verdict CAUTION · ${ev.cautions[0] ?? "needs EV crew and IV lead acceptance"}` }
        : { state: "fail", note: `Verdict NO-GO · ${ev.reasons[0] ?? "route fails a hard limit"}` },
  "Turn-back time": (ev, result) => {
    if (!ev.end) return null;
    const cap = result.s.evaLimitMin;
    const ok = ev.end.t <= cap;
    const home = fmtLmst(result.env.startLmst + ev.end.t / MARS_HOUR_MIN);
    return {
      state: ok ? "pass" : "fail",
      note: `Home by ${home} LMST · ${fmtHM(ev.end.t)} of ${fmtHM(cap)} cap${ok ? ` · ${Math.round(cap - ev.end.t)} min spare` : ""}`,
    };
  },
};

export function autoChecks(blocks: ChecklistBlock[], ev: Evaluation | null, result: MissionResult | null): AutoChecks {
  const out: AutoChecks = {};
  if (!ev || !result) return out;
  for (const block of blocks)
    for (const item of block.items) {
      const rule = RULES[item.title];
      if (!rule || (item.owner !== "Auto" && item.owner !== "Auto+")) continue;
      const check = rule(ev, result);
      if (check) out[item.id] = check;
    }
  return out;
}

export function withAuto(done: ReadonlySet<string>, auto: AutoChecks): Set<string> {
  const next = new Set([...done].filter((id) => !auto[id] || auto[id].state === "review"));
  for (const [id, c] of Object.entries(auto)) if (c.state === "pass") next.add(id);
  return next;
}
