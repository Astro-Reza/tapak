import { useMemo } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { HazardAlert } from "@/components/marswalk/alerts";
import { useToast } from "@/components/marswalk/toaster";
import { LogLine, MetricTile, ScreenHeading, StatList, StatRow } from "@/components/marswalk/primitives";
import { MissionGate } from "@/sim/controls";
import { useMission } from "@/sim/mission";
import { linkBars, type LinkBars } from "@/sim/suit-model";
import { evaView, fmtHM, planView } from "@/sim/view";
import { motionMs, stagger } from "@/lib/motion";
import { PlanScreenLoaded, ROUTE_BOX } from "./plan";

function SignalBars({ bars, label }: LinkBars) {
  const tone = bars >= 3 ? "bg-safe" : bars === 2 ? "bg-caution" : "bg-danger";
  return (
    <span role="img" aria-label={`Signal ${bars} of 4 · ${label}`} title={label} className="flex h-[18px] shrink-0 items-end gap-[3px]">
      {[1, 2, 3, 4].map((b) => (
        <span key={b} className={`w-[4px] rounded-[1px] transition-colors ${b <= bars ? tone : "bg-line-subtle"}`} style={{ height: 4 + b * 3.5 }} />
      ))}
    </span>
  );
}

export function EvaMapScreen() {
  return (
    <MissionGate>
      <EvaMapLoaded />
    </MissionGate>
  );
}

function EvaMapLoaded() {
  const group = motionMs("stagger-group");
  const { data, result, ev, evaT, setEvaT, playing, setPlaying, busy, replanFromHere, link } = useMission();
  const signal = linkBars(link.relayOnline, link.suit ? (Date.now() - link.suit.at) / 1000 : null, link.delayS);
  const toast = useToast();
  const replan = (kind: "return" | "skip") => {
    const r = replanFromHere(kind);
    if ("error" in r) return toast(r.error);
    toast(r.note, kind === "return" ? { safety: true } : undefined);
  };
  const plan = useMemo(() => planView(data!, result!, ev!, ROUTE_BOX), [data, result, ev]);
  const view = useMemo(() => evaView(data!, result!, ev!, evaT, ROUTE_BOX, plan.proj), [data, result, ev, evaT, plan]);
  const hazard = plan.hazard;
  if (!view || !ev?.end) return <p role="alert" className="p-xl t-body-m text-danger">No route: {ev?.error ?? "plan first"}</p>;
  const end = ev.end;
  const s = result!.s;

  return (
    <PlanScreenLoaded
      eva={{
        left: (
      <ScrollArea data-tour="eva-progress" className="shrink-0 bg-raised xl:w-rail" fill aria-label="EVA progress">
      <aside className="flex flex-1 flex-col gap-lg px-lg py-xl">
        <ScreenHeading title="EVA progress" sub={`T+${fmtHM(evaT)} of ${fmtHM(s.evaLimitMin)} cap · simulated walk on the plan`} />
        <div className="flex items-center gap-sm" role="group" aria-label="Simulated EVA clock">
          <Button variant="secondary" aria-label="Back 10 minutes" onClick={() => setEvaT(Math.max(0, evaT - 10))}>
            −10
          </Button>
          <Button className="min-w-0 flex-1" onClick={() => {
            if (!playing && evaT >= end.t) setEvaT(0);
            setPlaying(!playing);
          }}>
            {playing ? "Pause" : "Play walk"}
          </Button>
          <Button variant="secondary" aria-label="Forward 10 minutes" onClick={() => setEvaT(Math.min(end.t, evaT + 10))}>
            +10
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-sm" role="group" aria-label="Replan from here">
          <Button variant="secondary" className="text-danger" disabled={busy} onClick={() => replan("return")}>
            Return now
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => replan("skip")}>
            Skip next stop
          </Button>
        </div>
        {view.st.level !== "nominal" ? (
          <p role="alert" className={view.st.level === "return" ? "t-label-m text-danger" : "t-label-m text-caution"}>
            {view.st.level === "return" ? "Start your return now: O₂ or EVA time covers the walk home only." : "Reserve below plan margin."}
          </p>
        ) : null}
        <div className="-mx-lg grid grid-cols-2 gap-px border-y border-line-subtle bg-line-subtle sm:grid-cols-3 lg:grid-cols-6 xl:grid-cols-2">
          {view.tiles.map((tile, i) => (
            <MetricTile
              key={tile.label}
              {...tile}
              variant="grid"
              className="min-w-0 bg-raised"
              style={stagger(i, group)}
            />
          ))}
        </div>
        <Card className="-mx-lg shrink-0 rounded-none border-x-0 bg-raised">
          <CardHeader title="Prediction" meta="modelled" delay={group * 2} />
          <StatList className="px-md py-sm">
            {view.prediction.map((row) => (
              <StatRow key={row.label} {...row} />
            ))}
          </StatList>
        </Card>
      </aside>
      </ScrollArea>
        ),
        right: (
      <ScrollArea data-tour="eva-device" className="shrink-0 bg-raised xl:w-rail" fill aria-label="Connectivity">
      <aside className="flex flex-1 flex-col gap-lg px-lg py-xl">
        <div className="flex flex-col gap-xs">
          <div className="flex items-center gap-sm">
            <p className="min-w-px flex-1 t-label-m text-fg">Tablet — HUD</p>
            <SignalBars {...signal} />
          </div>
          <p className="t-caption text-fg-muted">{signal.label}</p>
          {view.position ? <p className="t-data-telemetry text-fg-secondary">{`${view.position.lat} · ${view.position.lon}`}</p> : null}
        </div>
        <Card className="-mx-lg shrink-0 rounded-none border-x-0 bg-raised">
          <CardHeader title="Telemetry" meta={link.suit ? "modelled · suit position live" : "modelled from the plan"} delay={group} />
          <StatList className="px-md py-sm">
            {view.telemetry.map((row) => (
              <StatRow key={row.label} {...row} />
            ))}
          </StatList>
        </Card>
        <section className="flex flex-col gap-xs xl:min-h-px xl:flex-1 xl:overflow-hidden">
          <h2 className="t-data-telemetry text-fg-muted">System log</h2>
          <ul className="flex flex-col gap-xs">
            {view.log.map((line) => (
              <LogLine key={`${line.time}-${line.message}`} {...line} />
            ))}
          </ul>
        </section>
      </aside>
      </ScrollArea>
        ),
        overlay: hazard ? (
          <div
            data-tour="hazard-card"
            className="xl:absolute xl:top-xl xl:left-xl xl:z-20 xl:w-[min(420px,calc(100%_-_32px))] pointer-events-auto"
          >
            <HazardAlert title={hazard.title} body={hazard.body} action={hazard.action} />
          </div>
        ) : null,
      }}
    />
  );
}
