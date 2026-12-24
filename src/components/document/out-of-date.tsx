import { Button } from "@/components/ui/button";

/** Shown above an AI result made from an older schedule. The old text stays visible underneath. */
export function OutOfDate({ onRefresh, loading }: { onRefresh: () => void; loading: boolean }) {
  return (
    <div className="no-print mb-4 flex flex-wrap items-center gap-2" data-testid="out-of-date">
      <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
        Out of date
      </span>
      <span className="min-w-0 text-xs text-muted-foreground">The schedule changed since this was made.</span>
      <Button type="button" variant="outline" className="min-h-10 text-xs" disabled={loading} onClick={onRefresh}>
        {loading ? "Refreshing…" : "Refresh"}
      </Button>
    </div>
  );
}
