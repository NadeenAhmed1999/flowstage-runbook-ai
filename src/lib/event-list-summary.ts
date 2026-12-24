import type { SavedEventSummary, SavedEventInput } from "@/lib/event-store";
import type { StoredAiResults } from "@/lib/ai-results";
import { eventFromSaved } from "@/lib/event-persist";
import { rehashStored } from "@/lib/ai-results";
import { scheduleHash } from "@/lib/schedule-hash";
import { formatOverviewDateRange, overviewSummary } from "@/lib/overview-summary";

export function eventListSummary(row: SavedEventSummary, locale?: string) {
  const event = eventFromSaved(row.eventMeta, row.ops);
  return { ...overviewSummary(event), dateRange: formatOverviewDateRange(event, locale) };
}

export function canDeleteEvent(ownerId: string, userId: string | null): boolean {
  return userId !== null && ownerId === userId;
}

/** Insert only: never reuse the source event's id or owner. */
export function duplicateEventInput(row: Pick<SavedEventSummary, "title" | "eventMeta" | "ops"> & { aiResults?: unknown }): SavedEventInput & { aiResults?: StoredAiResults | null } {
  const title = `${row.title} (copy)`;
  const eventMeta = { ...structuredClone(row.eventMeta), name: title };
  const ops = structuredClone(row.ops);
  const copy = { id: crypto.randomUUID(), title, eventMeta, ops };
  if (row.aiResults == null) return copy;
  // Same schedule, new title: results that were current for the source stay current for the copy.
  const from = scheduleHash(eventFromSaved(row.eventMeta, row.ops));
  const to = scheduleHash(eventFromSaved(eventMeta, ops));
  return { ...copy, aiResults: rehashStored(structuredClone(row.aiResults), from, to) as StoredAiResults };
}

export function eventListState(ready: boolean, userId: string | null, loading: boolean, error: boolean, count: number) {
  if (!ready) return "loading";
  if (!userId) return "signed-out";
  if (loading) return "loading";
  if (error) return "error";
  return count === 0 ? "empty" : "ready";
}