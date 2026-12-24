import type { Conflict } from "@/lib/conflicts";
import { toMin, type Field, type OpsModel, type ProgrammeItem } from "@/lib/event-model";
import { isItemToday } from "@/lib/live-log";

export const DOCUMENT_TABS = [
  { id: "schedule", label: "Schedule" },
  { id: "checks", label: "Checks" },
  { id: "summary", label: "AI summary" },
  { id: "readiness", label: "Readiness" },
  { id: "review", label: "AI review" },
  { id: "briefs", label: "Briefs" },
] as const;

export type DocumentTab = (typeof DOCUMENT_TABS)[number]["id"];
export type DayFilter = "all" | number;

/** Unknown or missing URL values always open the schedule. */
export function normalizeDocumentTab(value: unknown): DocumentTab {
  return DOCUMENT_TABS.some((tab) => tab.id === value) ? value as DocumentTab : "schedule";
}

export function groupChecksBySeverity(checks: Conflict[]): Record<Conflict["severity"], Conflict[]> {
  return {
    high: checks.filter((check) => check.severity === "high"),
    medium: checks.filter((check) => check.severity === "medium"),
    low: checks.filter((check) => check.severity === "low"),
  };
}

function fieldMissing<T>(field: Field<T>): boolean {
  if (field.state === "not_required") return false;
  if (field.state === "unknown" || field.value == null) return true;
  if (typeof field.value === "string") return field.value.trim().length === 0;
  if (Array.isArray(field.value)) return field.value.length === 0;
  return false;
}

/** Only these three collapsed-card fields are reported; not_required is complete. */
export function missingItemFields(item: ProgrammeItem): string[] {
  return [
    fieldMissing(item.room) ? "room" : null,
    fieldMissing(item.av) ? "AV" : null,
    fieldMissing(item.owner) ? "owner" : null,
  ].filter((label): label is string => label !== null);
}

export function venueRoomsSummary(ops: OpsModel): string {
  const venue = ops.venue.name.value?.trim() || "not set";
  const rooms = ops.rooms.length ? ops.rooms.map((room) => room.name).join(", ") : "none";
  return `Venue: ${venue} · Rooms: ${rooms}`;
}

export function scheduleDays(items: ProgrammeItem[]): number[] {
  return [...new Set(items.map((item) => item.day))].sort((a, b) => a - b);
}

export function filterScheduleDay(items: ProgrammeItem[], day: DayFilter): ProgrammeItem[] {
  return day === "all" ? items : items.filter((item) => item.day === day);
}

/**
 * On a real event day, target the current item, then the next one. Otherwise target
 * the first visible item. Parallel items retain their normal schedule order.
 */
export function jumpTarget(
  items: ProgrammeItem[],
  selectedDay: DayFilter,
  eventStartDate: string,
  now = new Date(),
): ProgrammeItem | undefined {
  const visible = [...filterScheduleDay(items, selectedDay)]
    .sort((a, b) => a.day - b.day || toMin(a.start) - toMin(b.start) || a.id.localeCompare(b.id));
  if (visible.length === 0) return undefined;
  const today = visible.filter((item) => isItemToday(eventStartDate, item.day, now));
  if (today.length === 0) return visible[0];
  const minutes = now.getHours() * 60 + now.getMinutes();
  return today.find((item) => toMin(item.start) <= minutes && toMin(item.end) >= minutes)
    ?? today.find((item) => toMin(item.start) >= minutes)
    ?? today[0];
}
