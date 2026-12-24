import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Check, Clock, Pin, Play } from "lucide-react";
import { AppTopbar } from "@/components/app-shell/topbar";
import { useEvent } from "@/components/event-context";
import { useLiveActions } from "@/components/document/use-live-actions";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatOverviewDateRange } from "@/lib/overview-summary";
import { STATUS_LABEL, type ProgrammeItem } from "@/lib/event-model";
import { isItemToday, nowHHMM, selectLiveView } from "@/lib/live-log";
import { latestEndByDay, setLatestEnd } from "@/lib/latest-end";

export const Route = createFileRoute("/app/live")({
  head: () => ({ meta: [
    { title: "Live · FlowStage" },
    { name: "description", content: "Run your event on the day: start, finish and catch up sessions." },
    { property: "og:title", content: "Live · FlowStage" },
    { property: "og:description", content: "Live event operations for your current event." },
  ] }),
  component: LivePage,
});

function LivePage() {
  const { event, ops, setOps, reset } = useEvent();
  const [clock, setClock] = useState<string>("");
  useEffect(() => {
    const tick = () => setClock(nowHHMM());
    tick();
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, []);

  const days = useMemo(() => [...new Set(ops.items.map(i => i.day))].sort((a, b) => a - b), [ops.items]);
  const [todayDay, setTodayDay] = useState<number | null>(null);
  useEffect(() => { setTodayDay(days.find(d => isItemToday(event.date, d)) ?? null); }, [days, event.date]);
  const [picked, setPicked] = useState<number | null>(null);
  const day = picked ?? todayDay ?? days[0] ?? 1;
  // Kept with the event (ops.latestEnd), so it survives a refresh and is saved with the event.
  const hardStops = useMemo(() => latestEndByDay(ops), [ops]);
  const { logActualTime, openRunningLate, undoActuals, dialog } = useLiveActions({ ops, setOps, eventDate: event.date, hardStops });
  const view = selectLiveView(ops.items, day);
  const roomName = (i: ProgrammeItem) => i.room.value ? ops.rooms.find(r => r.id === i.room.value)?.name ?? "" : "";

  const card = (i: ProgrammeItem, live: boolean) => (
    <article key={i.id} className="rounded-lg border border-border bg-background p-4" data-testid={live ? "now-card" : "next-card"}>
      <p className="text-xs text-muted-foreground">{i.start}–{i.end}{roomName(i) ? ` · ${roomName(i)}` : ""}</p>
      <h3 className="mt-1 text-base font-semibold text-foreground">{i.title}</h3>
      <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
        {i.actualStart && <span className="rounded bg-secondary px-1.5 py-0.5 font-mono">Started {i.actualStart}</span>}
        {i.pinned && <span className="inline-flex items-center gap-1 text-muted-foreground"><Pin className="h-3.5 w-3.5" fill="currentColor" />Fixed start</span>}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button className="min-h-12" onClick={() => logActualTime(i)}>{live ? <><Check className="h-4 w-4" />Done</> : <><Play className="h-4 w-4" />Start now</>}</Button>
        <Button variant="outline" className="min-h-12" onClick={() => openRunningLate(i.id)}><Clock className="h-4 w-4" />Running late?</Button>
      </div>
    </article>
  );
  const heading = (t: string) => <h2 className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-muted-foreground">{t}</h2>;

  return (
    <>
      <AppTopbar title="Live" primary="none" breadcrumb={`Events / ${event.name}`} subtitle={`${formatOverviewDateRange(event)}${clock ? ` · ${clock}` : ""}`} />
      <div className="flex-1 overflow-auto p-4 sm:p-6">
        <div className="mx-auto max-w-2xl space-y-5">
          {ops.items.length === 0 ? (
            <EmptyState
              title="No programme items"
              action={<Button asChild className="min-h-11"><Link to="/app/import">Import agenda</Link></Button>}
              secondary={<Button type="button" variant="link" className="min-h-11" onClick={reset}>Use the sample</Button>}
            />
          ) : <>
            <div>
              <p className="text-sm font-semibold text-navy">{event.name}</p>
              <p className="font-mono text-2xl font-bold text-foreground" aria-label="Current time">{clock}</p>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Day">
              {days.map(d => <Button key={d} size="sm" variant={d === day ? "default" : "outline"} className="min-h-11" aria-pressed={d === day} onClick={() => setPicked(d)}>Day {d}</Button>)}
            </div>
            {todayDay === null && <p className="rounded-md bg-surface px-3 py-2 text-xs text-muted-foreground">Practice mode: this is not today's date. Start/Done are recorded, but no catch-up prompts appear.</p>}
            <label className="flex min-h-11 items-center gap-2 text-xs text-muted-foreground">
              <span>Day {day} · Latest end</span>
              <Input type="time" aria-label={`Day ${day} latest end`} className="min-h-11 w-32" value={hardStops[day] ?? ""} onChange={e => setOps(setLatestEnd(ops, day, e.target.value))} />
            </label>
            {view.now.length === 0 && view.next.length === 0 ? <p className="text-sm font-semibold text-foreground">Day complete</p> : <>
              {view.now.length > 0 && <section className="space-y-2" aria-label="Now">{heading("Now")}{view.now.map(i => card(i, true))}</section>}
              {view.next.length > 0 && <section className="space-y-2" aria-label="Next">{heading("Next")}{view.next.map(i => card(i, false))}</section>}
            </>}
            {view.later.length > 0 && <section className="space-y-2" aria-label="Later">{heading("Later")}
              <ul className="divide-y divide-border rounded-lg border border-border bg-background text-sm">
                {view.later.map(i => <li key={i.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] gap-2 px-3 py-2"><span className="font-mono text-xs">{i.start}</span><span className="truncate">{i.title}</span><span className="text-xs text-muted-foreground">{STATUS_LABEL[i.status]}</span></li>)}
              </ul>
            </section>}
            {view.done.length > 0 && <details className="rounded-lg border border-border bg-background" aria-label="Done">
              <summary className="min-h-11 cursor-pointer px-3 py-3 text-sm font-medium">{view.done.length} completed</summary>
              <ul className="divide-y divide-border border-t border-border text-sm">
                {view.done.map(i => <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-1">
                  <div className="min-w-0"><p className="truncate">{i.title}</p><p className="font-mono text-xs text-muted-foreground">Started {i.actualStart ?? "—"} · Ended {i.actualEnd ?? "—"}</p></div>
                  <button type="button" className="min-h-11 px-2 text-xs font-medium text-muted-foreground underline-offset-4 hover:underline" onClick={() => undoActuals(i)}>Undo</button>
                </li>)}
              </ul>
            </details>}
          </>}
        </div>
      </div>
      {dialog}
    </>
  );
}
