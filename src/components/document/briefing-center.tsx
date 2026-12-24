import { friendlyAiError, type FriendlyAiError } from "@/lib/ai-errors";
import { AiErrorNotice } from "@/components/ai-error-notice";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mic, Users, Headphones, Megaphone, Printer, RefreshCw, ClipboardList, Crown } from "lucide-react";
import {
  generateBriefing,
  type Briefing,
  type BriefingAudience,
} from "@/lib/generate-briefing.functions";
import type { RunSheet } from "@/lib/generate-run-sheet.functions";
import type { EventData } from "@/components/event-context";
import { labelTimelineParts, partAssignmentsBrief } from "@/lib/part-presentation";
import { EmptyState } from "@/components/ui/empty-state";
import { GenerateAiSummaryButton } from "@/components/document/ai-summary-button";
import type { AiSummaryControl } from "@/hooks/use-ai-summary";
import { Button } from "@/components/ui/button";
import { useEvent } from "@/components/event-context";
import { isStale } from "@/lib/ai-results";
import { OutOfDate } from "@/components/document/out-of-date";

type Channel = {
  id: BriefingAudience;
  label: string;
  recipient: string;
  description: string;
  icon: typeof Mic;
};

const CHANNELS: Channel[] = [
  {
    id: "speaker",
    label: "Speaker Brief",
    recipient: "Keynote & session speakers",
    description: "Arrival, mic, stage map, time-on-stage.",
    icon: Mic,
  },
  {
    id: "moderator",
    label: "Moderator Brief",
    recipient: "Session moderators",
    description: "Framing, intros, hard in/out, Q&A discipline.",
    icon: Users,
  },
  {
    id: "production",
    label: "Production Brief",
    recipient: "AV, FOH & stage management",
    description: "Cue stack, mic plot, transitions, contingency.",
    icon: Headphones,
  },
  {
    id: "registration",
    label: "Registration Brief",
    recipient: "Registration & FOH team",
    description: "Door times, badge desk, VIP check-in, escalations.",
    icon: ClipboardList,
  },
  {
    id: "sponsor",
    label: "Sponsor Brief",
    recipient: "Sponsor & partner activations",
    description: "Branded moments, signage, networking windows.",
    icon: Megaphone,
  },
  {
    id: "executive",
    label: "Executive Summary",
    recipient: "Leadership & stakeholders",
    description: "One-page view: objectives, risks, key moments.",
    icon: Crown,
  },
];

type ChannelState = {
  loading: boolean;
  error: FriendlyAiError | null;
};

const EMPTY_STATE: ChannelState = { loading: false, error: null };

export function BriefingCenter({
  event,
  runSheet,
  summary,
}: {
  event: EventData;
  runSheet: RunSheet | null;
  /** Present only while the AI summary is missing. */
  summary?: AiSummaryControl | undefined;
}) {
  const fn = useServerFn(generateBriefing);
  const { ai, scheduleHash, setAiResult } = useEvent();
  const [active, setActive] = useState<BriefingAudience>("speaker");
  const [status, setStatus] = useState<Record<BriefingAudience, ChannelState>>({
    speaker: EMPTY_STATE,
    moderator: EMPTY_STATE,
    production: EMPTY_STATE,
    registration: EMPTY_STATE,
    sponsor: EMPTY_STATE,
    executive: EMPTY_STATE,
  });

  const update = (id: BriefingAudience, patch: Partial<ChannelState>) =>
    setStatus((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  /** Briefs live with the other AI results (saved with the event); loading and errors stay local. */
  const channelOf = (id: BriefingAudience) => ({ ...status[id], brief: ai.briefs[id] ?? null });

  const run = async (id: BriefingAudience) => {
    if (!runSheet) return;
    update(id, { loading: true, error: null });
    const madeFrom = scheduleHash;
    try {
      const brief = await fn({
        data: {
          audience: id,
          eventName: event.name,
          eventType: event.type,
          eventDate: event.date,
          productionSummary: runSheet.productionSummary,
          timeline: labelTimelineParts(event, runSheet.timeline),
          partAssignments: partAssignmentsBrief(event),
          sponsors: event.sponsors.map((s) => ({ name: s.name, placement: s.placement })),
          avRequirements: event.avRequirements,
        },
      });
      setAiResult(`briefs.${id}`, brief, madeFrom);
      update(id, { loading: false });
    } catch (e) {
      update(id, {
        loading: false,
        error: friendlyAiError(e, "Couldn't generate this briefing. Try again."),
      });
    }
  };

  const activeState = channelOf(active);
  const activeChannel = CHANNELS.find((c) => c.id === active);
  if (!activeChannel) return null;

  return (
    <section className="rounded-sm border border-navy/15 bg-background">
      {/* Command bar */}
      <header className="flex items-center justify-between border-b border-border bg-navy px-5 py-3 text-navy-foreground">
        <div className="flex items-center gap-3">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em]">
            Briefing Center
          </p>
        </div>
        <p className="hidden font-mono text-[10px] uppercase tracking-[0.25em] text-navy-foreground/70 sm:block">
          {event.name}
        </p>
      </header>

      <div className="grid gap-0 md:grid-cols-[260px_1fr]">
        {/* Channels */}
        <nav className="border-b border-border bg-surface md:border-b-0 md:border-r">
          <ul>
            {CHANNELS.map((c) => {
              const state = channelOf(c.id);
              const isActive = c.id === active;
              const Icon = c.icon;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setActive(c.id)}
                    className={`flex w-full items-start gap-3 border-b border-border px-4 py-3 text-left transition-colors ${
                      isActive ? "bg-background" : "hover:bg-background/60"
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 h-4 w-4 ${isActive ? "text-accent" : "text-muted-foreground"}`}
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-navy">{c.label}</p>
                        <StatusDot state={state} />
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                        {c.description}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Console */}
        <div className="min-h-[360px] bg-background">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-accent">
                Channel
              </p>
              <p className="mt-0.5 text-sm font-semibold text-navy">
                {activeChannel.label}{" "}
                <span className="font-normal text-muted-foreground">
                  · {activeChannel.recipient}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(activeState.brief || activeState.loading || activeState.error) && <button
                type="button"
                onClick={() => run(active)}
                disabled={activeState.loading}
                className="inline-flex items-center gap-1.5 rounded-sm bg-accent px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-accent-foreground hover:bg-accent/90 disabled:opacity-60"
              >
                {activeState.loading ? (
                  <>
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent-foreground/40 border-t-accent-foreground" />
                    Generating
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3 w-3" />
                    {activeState.brief ? "Regenerate" : "Generate"}
                  </>
                )}
              </button>}
              {activeState.brief && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-background px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-foreground hover:bg-surface"
                >
                  <Printer className="h-3 w-3" /> Print
                </button>
              )}
            </div>
          </div>

          <div className="p-6">
            {activeState.error && (
              <div className="mb-4 rounded-sm border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                <AiErrorNotice error={activeState.error} />
              </div>
            )}

            {!activeState.brief && !activeState.loading && !activeState.error && (
              <EmptyState
                icon={activeChannel.icon}
                title="No briefs yet"
                description={runSheet ? undefined : "Generate the AI summary first."}
                action={!runSheet && summary
                  ? <GenerateAiSummaryButton summary={summary} />
                  : <Button type="button" className="min-h-11" disabled={!runSheet} onClick={() => run(active)}>Generate brief</Button>}
              />
            )}

            {activeState.loading && !activeState.brief && <LoadingShimmer />}

            {activeState.brief && isStale(ai, `briefs.${active}`, scheduleHash) && (
              <OutOfDate onRefresh={() => void run(active)} loading={activeState.loading} />
            )}

            {activeState.brief && <BriefingView brief={activeState.brief} />}
          </div>
        </div>
      </div>
    </section>
  );
}

function StatusDot({ state }: { state: ChannelState & { brief: Briefing | null } }) {
  if (state.loading)
    return <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />;
  if (state.error) return <span className="h-1.5 w-1.5 rounded-full bg-destructive" />;
  if (state.brief) return <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />;
  return <span className="h-1.5 w-1.5 rounded-full bg-border" />;
}

function LoadingShimmer() {
  return (
    <div className="space-y-3">
      <div className="shimmer h-3 w-1/2" />
      <div className="shimmer h-2 w-3/4" />
      <div className="shimmer h-2 w-2/3" />
      <div className="mt-6 shimmer h-2 w-5/6" />
      <div className="shimmer h-2 w-4/6" />
    </div>
  );
}

function BriefingView({ brief }: { brief: Briefing }) {
  return (
    <article className="space-y-8 animate-fade-in">
      <header className="border-b border-border pb-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-accent">
          {brief.recipient}
        </p>
        <h3 className="mt-2 text-2xl font-semibold tracking-tight text-navy">{brief.title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{brief.subtitle}</p>
        <p className="mt-4 text-sm leading-relaxed text-foreground/90">{brief.headline}</p>
      </header>

      <section>
        <h4 className="border-b border-border pb-2 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-muted-foreground">
          Key Moments
        </h4>
        <ol className="mt-3 space-y-1">
          {brief.keyMoments.map((m, i) => (
            <li
              key={i}
              className="grid grid-cols-[72px_1fr] gap-3 border-b border-border/60 py-2 last:border-0"
            >
              <span className="font-mono text-sm font-semibold text-navy">{m.time}</span>
              <div>
                <p className="text-sm font-medium text-foreground">{m.label}</p>
                {m.note && (
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{m.note}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-4">
        {brief.sections.map((s, i) => (
          <div key={i} className="rounded-sm border border-border bg-surface/40 p-4">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-accent">
              {s.heading}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-foreground/90">{s.body}</p>
          </div>
        ))}
      </section>

      <section>
        <h4 className="border-b border-border pb-2 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-muted-foreground">
          Reminders
        </h4>
        <ul className="mt-3 space-y-1.5 text-sm">
          {brief.reminders.map((r, i) => (
            <li key={i} className="flex gap-2 text-foreground/90">
              <span className="text-accent">›</span> {r}
            </li>
          ))}
        </ul>
      </section>

      <footer className="rounded-sm border-l-2 border-accent bg-surface/60 px-4 py-3">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-muted-foreground">
          On-the-day contact
        </p>
        <p className="mt-1 text-sm text-foreground">{brief.contact}</p>
      </footer>
    </article>
  );
}
