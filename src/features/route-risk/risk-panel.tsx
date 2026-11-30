import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/marswalk/primitives";
import { useMission } from "@/sim/mission";
import { bandSpan, mostRobust, pct, riskRows, riskSummary, riskTone } from "./risk";

const MODE_LABEL = { efficient: "Efficient", balanced: "Balanced", safest: "Safest" } as const;

export function RiskPanel() {
  const { ev, result, settings, update, busy } = useMission();
  const risk = ev?.risk;
  if (!risk || !result) return null;
  const robust = mostRobust(result.modes, settings.mode);
  return (
    <section aria-label="Route uncertainty" className="flex flex-col gap-sm rounded-sm bg-panel px-md py-sm" aria-busy={busy}>
      <div className="flex items-center gap-sm">
        <p className="min-w-0 flex-1 t-data-telemetry text-fg-muted">Uncertainty · {risk.n} samples · seed {risk.seed}</p>
        <StatusChip status={riskTone(risk)} />
      </div>
      <p className="t-data-coordinate text-fg">
        {pct(risk.pGo)} <span className="t-body-s text-fg-secondary">chance of GO</span>
      </p>
      <p className="t-body-s text-fg-secondary">{riskSummary(risk)}</p>
      <dl className="flex flex-col gap-sm">
        {riskRows(risk, result.s).map((row) => {
          const span = bandSpan(row.band, Math.min(0, row.band.p10), row.max);
          return (
            <div key={row.label} className="flex flex-col gap-xs">
              <div className="flex items-baseline gap-sm">
                <dt className="min-w-0 flex-1 t-body-s text-fg-secondary">{row.label}</dt>
                <dd className="t-data-telemetry text-fg">
                  {row.fmt(row.band.p50)} <span className="text-fg-muted">({row.fmt(row.band.p10)}–{row.fmt(row.band.p90)}) {row.unit}</span>
                </dd>
              </div>
              <div aria-hidden="true" className="relative h-xs rounded-pill bg-inset">
                <span className="absolute inset-y-0 rounded-pill bg-fg-muted" style={{ left: `${span.left}%`, width: `${span.width}%` }} />
                <span className="absolute inset-y-0 w-px bg-fg" style={{ left: `${span.mid}%` }} />
              </div>
            </div>
          );
        })}
      </dl>
      <p className="t-caption text-fg-muted">
        Bars show P10 to P90 with the median marked. Samples vary suit mass, metabolic cost, gravity scaling, pace, stop length, slope error and MEDA weather.
        Walk-back uses the nominal return field scaled per sample.
      </p>
      <div className="flex flex-wrap gap-sm">
        {robust !== settings.mode ? (
          <Button size="control" variant="secondary" disabled={busy} onClick={() => update({ mode: robust })}>
            Use {MODE_LABEL[robust]} · {pct(result.modes[robust].risk?.pGo ?? 0)} GO
          </Button>
        ) : null}
        <Button size="control" variant="secondary" disabled={busy} onClick={() => update({ seed: settings.seed + 1 })}>
          Resample
        </Button>
      </div>
    </section>
  );
}
