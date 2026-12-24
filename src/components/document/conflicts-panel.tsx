import { useRef, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import type { OpsModel } from "@/lib/event-model";
import { detectConflicts, type Conflict } from "@/lib/conflicts";
import { groupChecksBySeverity } from "@/lib/run-of-show-view";

const tone = {
  high: "bg-destructive/10 text-destructive",
  medium: "bg-accent/10 text-accent",
  low: "bg-secondary text-muted-foreground",
};

const btn = "inline-flex min-h-10 items-center rounded px-3 py-1";

/** Checks that are open, and the ones the user dismissed that would otherwise still show. */
export function splitConflicts(ops: OpsModel): { open: Conflict[]; dismissed: Conflict[] } {
  const all = detectConflicts({ ...ops, dismissedConflicts: [] });
  return {
    open: all.filter((c) => !ops.dismissedConflicts.includes(c.id)),
    dismissed: all.filter((c) => ops.dismissedConflicts.includes(c.id)),
  };
}

export const restoreConflict = (ops: OpsModel, id: string): OpsModel => ({ ...ops, dismissedConflicts: ops.dismissedConflicts.filter((x) => x !== id) });

/** Deterministic conflicts and gaps. Changes are applied only after explicit confirmation. */
export function ConflictsPanel({ ops, setOps }: { ops: OpsModel; setOps: (m: OpsModel) => void }) {
  const { open: conflicts, dismissed } = splitConflicts(ops);
  const groups = groupChecksBySeverity(conflicts);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [showDismissed, setShowDismissed] = useState(false);
  const [openGroups, setOpenGroups] = useState({ medium: false, low: false });
  const latest = useRef(ops);
  latest.current = ops;
  const label = (id: string) => {
    const i = ops.items.find((x) => x.id === id);
    return i ? (i.code ? `${i.code}` : i.title) + ` (D${i.day} ${i.start})` : id;
  };
  const dismiss = (id: string) => {
    setOps({ ...ops, dismissedConflicts: [...ops.dismissedConflicts, id] });
    toast("Dismissed.", { action: { label: "Undo", onClick: () => setOps(restoreConflict(latest.current, id)) } });
  };

  const renderCheck = (c: Conflict) => (
    <li key={c.id} className="rounded-md border border-border p-3 text-xs" data-testid="conflict">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${tone[c.severity]}`}>{c.severity}</span>
        <p className="min-w-0 font-semibold text-foreground">{c.what}</p>
      </div>
      <dl className="mt-2 grid gap-1.5 sm:grid-cols-2">
        <div><dt className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">Affected</dt><dd>{c.itemIds.length ? c.itemIds.slice(0, 8).map(label).join(", ") + (c.itemIds.length > 8 ? ` +${c.itemIds.length - 8}` : "") : "Whole event"}</dd></div>
        <div><dt className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">Why it matters</dt><dd>{c.why}</dd></div>
        <div><dt className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">Recommended resolution</dt><dd>{c.resolution}</dd></div>
        <div><dt className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">Operational impact</dt><dd>{c.impact}</dd></div>
      </dl>
      <div className="no-print mt-2 flex flex-wrap items-center gap-2">
        {c.patch && confirming !== c.id && (
          <button type="button" onClick={() => setConfirming(c.id)} className={`${btn} bg-navy font-medium text-navy-foreground`}>
            {c.patch.label}…
          </button>
        )}
        <button type="button" onClick={() => dismiss(c.id)} className={`${btn} border border-border text-muted-foreground hover:bg-surface`}>
          Dismiss
        </button>
      </div>
      {c.patch && confirming === c.id && (
        <div className="no-print mt-2 rounded border border-accent/40 bg-accent/5 p-2">
          <p className="text-foreground">{c.patch.description}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => { setOps(c.patch!.apply(ops)); setConfirming(null); }} className={`${btn} bg-accent font-medium text-accent-foreground`}>Apply change</button>
            <button type="button" onClick={() => setConfirming(null)} className={`${btn} border border-border`}>Cancel</button>
          </div>
        </div>
      )}
    </li>
  );

  const collapsibleGroup = (severity: "medium" | "low", label: string) => {
    const checks = groups[severity];
    if (checks.length === 0) return null;
    const expanded = openGroups[severity];
    return (
      <section key={severity} data-testid={`${severity}-checks`}>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setOpenGroups((current) => ({ ...current, [severity]: !current[severity] }))}
          className="flex min-h-11 w-full items-center gap-2 rounded-md border border-border bg-surface px-3 text-left text-xs font-semibold text-foreground"
        >
          {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          {label} ({checks.length})
        </button>
        {expanded && <ul className="mt-3 space-y-3">{checks.map(renderCheck)}</ul>}
      </section>
    );
  };

  return (
    <section className="rounded-lg border border-border bg-background p-5" data-testid="conflicts-panel">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-accent" />
        <h3 className="text-sm font-semibold text-navy">Automatic checks</h3>
        <span className="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground">{conflicts.length} open</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Found automatically from your schedule. Nothing changes unless you confirm.</p>
      <div className="mt-4 space-y-4">
        {groups.high.length > 0 && (
          <section data-testid="high-checks">
            <h4 className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-destructive">High ({groups.high.length})</h4>
            <ul className="space-y-3">{groups.high.map(renderCheck)}</ul>
          </section>
        )}
        {collapsibleGroup("medium", "Medium")}
        {collapsibleGroup("low", "Low")}
        {conflicts.length === 0 && <p className="text-xs text-muted-foreground">No open checks</p>}
      </div>
      {dismissed.length > 0 && (
        <div className="no-print mt-3 text-xs">
          <button type="button" aria-expanded={showDismissed} onClick={() => setShowDismissed((v) => !v)} className={`${btn} -ml-3 font-medium text-muted-foreground hover:text-foreground`}>
            Dismissed ({dismissed.length})
          </button>
          {showDismissed && (
            <ul className="mt-1 divide-y divide-border rounded-md border border-border" data-testid="dismissed-list">
              {dismissed.map((c) => (
                <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-1">
                  <p className="min-w-0 text-muted-foreground">{c.what}</p>
                  <button type="button" onClick={() => setOps(restoreConflict(ops, c.id))} className={`${btn} border border-border font-medium text-foreground hover:bg-surface`}>Restore</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
