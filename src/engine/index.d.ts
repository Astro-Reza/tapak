export interface Grid {
  rows: number;
  cols: number;
  cell: [number, number];
  x0: number;
  z0: number;
  elev: Float32Array;
  slope: Float32Array;
  sky?: Float32Array;
  rough?: Float32Array;
  roughM?: Float32Array;
}

export interface Photo { id: string; sol: number; bearing: number; elev: number; url: string; full: string; credit: string }
export interface Stop { id: string; xz: [number, number]; elev: number; lat: number; lon: number; sols: number[]; photos?: Photo[]; dwellMin?: number }

export interface WeatherStat { median: number; min?: number; max?: number }
export interface WeatherHour {
  lmst_hour: number;
  air_K?: WeatherStat;
  ground_K?: WeatherStat;
  pressure_Pa?: WeatherStat;
}

export interface Suit {
  bodyKg: number;
  suitKg: number;
  o2CapacityL: number;
  walkSpeed: number;
  maxSlopeDeg: number;
  cautionSlopeDeg: number;
  reserveFactor: number;
  reserveFrac: number;
  kSuit: number;
  dwellMin: number;
  stationVO2: number;
  evaLimitMin: number;
  gScale?: number;
}

export interface PathPoint { x: number; z: number; y: number; slope: number; sky: number; cell: number; dwell?: number }
export interface ProfileSample extends PathPoint {
  i: number;
  t: number;
  o2: number;
  dist: number;
  dose: number;
}
export interface Leg { from: string; to: string; startIdx: number }
export interface CostWeights { alpha: number; beta: number; delta: number }
export function blend(t: number): CostWeights;
export function findPath(g: Grid, a: [number, number], b: [number, number], s?: Suit, edge?: unknown): PathPoint[];
export function profile(path: PathPoint[], s?: Suit, env?: Env | null, model?: unknown): ProfileSample[];
export function oxygen(powerW: number, timeS: number): { vo2Lpm: number; o2L: number; o2g: number; co2L: number; heatW: number };
export interface Plan { path: PathPoint[]; legs: Leg[]; error?: string }
export interface WalkBack { ok: boolean; minMarginL: number; worstIdx: number }
export interface PlanRow {
  km: number; walkMin: number; stopMin: number; o2LeftL: number; o2LeftPct: number; doseMSv: number;
  targets: number; targetsOf: number; Q: number; flatPaceMin: number;
}
export type Verdict = "GO" | "CAUTION" | "NO-GO";

export interface Evaluation {
  plan: Plan;
  error?: string;
  prof?: ProfileSample[];
  end?: ProfileSample;
  wb?: WalkBack;
  row?: PlanRow;
  go: boolean;
  reasons: string[];
  cautions: string[];
  verdict: Verdict;
  maxFromStartKm: number;
  maxSlope: number;
  risk?: Risk | null;
}

export interface ReturnField { cost: Float64Array; start: number }

export interface ProfileDef<P> { label: string; params: P; source: Record<keyof P & string, string> }
export type ScienceId = "app-60kg" | "app-50kg" | "model-40kg";
export type PolicyId = "engine" | "hold-sheet";
export interface PolicyParams {
  maxSlopeDeg: number; cautionSlopeDeg: number; reserveFrac: number; reserveFactor: number; evaLimitMin: number;
  walkbackMaxKm: number | null;
}
export const SCIENCE_PROFILES: Record<ScienceId, ProfileDef<{ suitKg: number }>>;
export const POLICY_PROFILES: Record<PolicyId, ProfileDef<PolicyParams>>;
export const DEFAULT_SCIENCE: ScienceId;
export const DEFAULT_POLICY: PolicyId;
export function suitFor(scienceId?: ScienceId, policyId?: PolicyId, extra?: Partial<Suit>): Suit;

export interface MissionData { grid: Grid; stops: Stop[]; hourly: WeatherHour[]; refElev: number }
export interface Env { hourly: WeatherHour[]; startLmst: number; refElev: number; wxQ?: number }
export type ModelKey = "acsmScaled" | "pandolfSantee" | "minetti";
export type Mode = "efficient" | "balanced" | "safest";
export interface MissionOptions {
  scienceId?: ScienceId; policyId?: PolicyId; startLmst?: number; kSuit?: number; modelKey?: ModelKey; o2CapacityL?: number;
  seed?: number; samples?: number;
}
export interface MissionResult {
  s: Suit;
  env: Env;
  field: ReturnField;
  modes: Record<Mode, Evaluation>;
  policy: ProfileDef<PolicyParams>;
  seed: number;
  planSlider(t: number): Evaluation;
}
export const MODES: Mode[];
export function planMission(data: MissionData, opts?: MissionOptions): MissionResult;
export function verdictOf(reasons: string[], cautions: string[]): Verdict;

export const SUIT: Suit;
export const MARS_G: number;
export const MARS_HOUR_MIN: number;
export const RADIATION: { refUGyDay: number; refPressurePa: number; quality: number; phiMV: number; source: string };
export function doseRate(pressurePa: number, sky?: number): number;
export function weatherAt(hourly: WeatherHour[], lmst: number, q?: number): { lmst: number; airK?: number; groundK?: number; pressurePa?: number };
export function envAt(env: Env | null, t: number, y: number): { pressurePa: number; lmst?: number; airK?: number; groundK?: number };
export function speedAt(slopeDeg: number, s?: Suit): number;
export function stationLpm(s?: Suit): number;

export interface Status {
  minutes: number; distM: number; evaLeftMin: number; o2LeftL: number; o2Pct: number; homeO2L: number; homeMin: number;
  reserveRatio: number; level: "nominal" | "caution" | "return"; doseMSv: number; slope: number;
  lmst?: number; airC: number | null; groundC: number | null; pressurePa: number; sky: number; doseRateUSvH: number;
  notes: string[]; slopeLevel: "ok" | "caution" | "no-go";
}
export function status(now: ProfileSample, end: ProfileSample, s?: Suit, env?: Env | null): Status;
export const MESSAGES: Record<Status["level"], string>;

export function returnField(g: Grid, startXZ: [number, number], s?: Suit, model?: string | null): ReturnField;
export function ringCells(g: Grid, field: ReturnField, o2LeftL: number, s?: Suit): number[];
export function reserveL(s?: Suit): number;
export function toCell(g: Grid, x: number, z: number): [number, number];
export function cellXZ(g: Grid, r: number, c: number): [number, number];

export const MODEL_NAMES: Record<ModelKey, string>;
export const DEFAULT_MODEL: ModelKey;
export const DAYLIGHT: [number, number];
export const COLD_GROUND_K: number;
export function windowOptions(hourly: WeatherHour[], durationMin: number, from?: number, to?: number): {
  opts: { hour: number; groundMinC: number; groundMaxC: number }[];
  best: number | null;
};
export interface LegO2 { from: string; to: string; walkO2L: number; walkMin: number; stopO2L: number; stopMin: number }
export function legBreakdown(plan: Plan, prof: ProfileSample[], s?: Suit): LegO2[];

export const SIM: { seed: number; trueKSuit: number; walkNoise: number; stopNoise: number; timeNoise: number };
export interface PlaybackRow extends LegO2 { measWalkO2L: number; measStopO2L: number; measWalkMin: number }
export function simulatePlayback(legs: LegO2[], sim?: typeof SIM, kSuitNow?: number): PlaybackRow[];
export function calibrateKSuit(rows: PlaybackRow[], kSuitNow?: number): number;

export type LinkType = "plan" | "status" | "alert" | "ack";
export interface LinkMessage { type: LinkType; payload: unknown; from: string; sentAt: number; deliverAt: number }
export interface Link { readonly delayS: number; setDelay(s: number): void; send(type: LinkType, payload: unknown): void; close(): void }
export const DEFAULT_DELAY_S: number;
export const LINK_TYPES: readonly LinkType[];
export function createLink(opts: {
  role: string; onMessage: (m: LinkMessage) => void; name?: string; now?: () => number;
  relay?: string | null; fetchFn?: typeof fetch; onRelay?: (online: boolean) => void;
}): Link;
export function createRelay(opts?: { now?: () => number }): (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse) => boolean;
export const KEEP_MS: number;
export const KEEP_N: number;
export const MAX_BYTES: number;
export function parseLinkMessage(text: string): LinkMessage;

export interface Recipe {
  v: 1; mode: Mode | "slider"; sliderT: number; modelKey: ModelKey; startLmst: number; kSuit: number; o2CapacityL: number;
  summary: { km: number; o2L: number } | null;
}
export function validatePlan(p: unknown): Recipe;
export function encodePlan(p: Recipe): string;
export function decodePlan(s: string): Recipe;
export function summaryMatches(a: Recipe["summary"], b: Recipe["summary"]): boolean;

export interface Sample {
  k: number; dwelling: boolean; dwellFrac?: number; x: number; z: number; y: number; t: number; dose: number; sky: number;
  o2: number; dist: number; slope: number;
  rate: number;
}
export function sampleAt(prof: ProfileSample[], T: number, s?: Suit): Sample;
export function walkBackMargin(grid: Grid, field: ReturnField, now: { x: number; z: number; o2: number }, s?: Suit): number;

export type Failure = "walkback" | "evaLimit" | "daylight" | "distance";
export interface Band { p10: number; p50: number; p90: number }
export interface Risk {
  n: number; seed: number; pGo: number; fail: Record<Failure, number>; top: Failure | null;
  bands: { evaMin: Band; o2LeftL: Band; marginL: Band; doseMSv: Band };
}
export interface UncertaintySpec {
  kSuitSigma: number; gravitySigma: number; suitKg: [number, number] | null; speedSigma: number; dwell: [number, number];
  slopeBiasSigma: number; slopeSigma: number; weather: boolean;
}
export interface Draw { k: number; slopeBias: number; slopeSigma: number; dwellMul: number; wxQ: number; s: Suit }
export const UNCERTAINTY: UncertaintySpec;
export const NO_UNCERTAINTY: UncertaintySpec;
export const SAMPLES: number;
export const DEFAULT_SEED: number;
export const P_GO_CAUTION: number;
export const FAILURES: Failure[];
export const FAILURE_TEXT: Record<Failure, string>;
export interface RiskContext { s: Suit; env: Env | null; field: ReturnField; model: string | null; capKm: number | null; seed: number; n: number; spec: UncertaintySpec }
export function evaluateUncertainty(ev: Evaluation, inputs: { s: Suit; env: Env | null; field: ReturnField; model?: string | null; distanceOk?: boolean },
  opts?: { n?: number; seed?: number; spec?: UncertaintySpec }): Risk | null;
export function riskContext(c: { s: Suit; env: Env | null; field: ReturnField; model: string | null; policyId?: PolicyId; opts: MissionOptions }): RiskContext;
export function withRisk(ev: Evaluation, c: RiskContext): Evaluation;
export function drawSample(spec: UncertaintySpec, s: Suit, seed: number, k: number): Draw;
export function perturbPath(path: PathPoint[], d: Draw, seed: number): PathPoint[];
export function percentile(sorted: ArrayLike<number>, q: number): number;
export function riskCaution(risk: Risk | null): string | null;
export function mulberry32(seed: number): () => number;
export function hash32(...xs: number[]): number;
