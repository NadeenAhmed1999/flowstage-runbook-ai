import { toMin, type ProgrammeItem } from "@/lib/event-model";

/** Device-local time in the same HH:MM format as programme times. */
export function nowHHMM(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function startItem(items: ProgrammeItem[], id: string, now: string): ProgrammeItem[] {
  return items.map(item => item.id === id ? { ...item, actualStart: now, status: "in_progress" } : item);
}

export function finishItem(items: ProgrammeItem[], id: string, now: string): ProgrammeItem[] {
  return items.map(item => item.id === id ? {
    ...item,
    actualStart: item.actualStart ?? item.start,
    actualEnd: now,
    status: "complete",
  } : item);
}

/** Positive means late, negative means early, relative to the scheduled start or end. */
export function lateBy(item: ProgrammeItem, kind: "start" | "end", now: string): number {
  return toMin(now) - toMin(kind === "start" ? item.start : item.end);
}

export function clearActuals(items: ProgrammeItem[], id: string): ProgrammeItem[] {
  return items.map(item => {
    if (item.id !== id) return item;
    const next: ProgrammeItem = { ...item, status: "planned" };
    delete next.actualStart;
    delete next.actualEnd;
    return next;
  });
}
