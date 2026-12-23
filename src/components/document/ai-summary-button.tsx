import { Button } from "@/components/ui/button";
import type { AiSummaryControl } from "@/hooks/use-ai-summary";

/** In-place trigger for the shared AI summary generation, with its loading and error states. */
export function GenerateAiSummaryButton({ summary }: { summary: AiSummaryControl }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <Button type="button" className="min-h-11" disabled={summary.loading} onClick={summary.generate}>
        {summary.loading ? "Generating…" : "Generate AI summary"}
      </Button>
      {summary.error && <p role="alert" className="max-w-sm text-xs text-destructive">{summary.error}</p>}
    </div>
  );
}
