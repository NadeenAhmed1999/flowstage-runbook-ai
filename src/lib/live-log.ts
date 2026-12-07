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

/** Whether an item's calendar day is today in the device's local timezone. */
export function isItemToday(eventStartDate: string, day: number, now = new Date()): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(eventStartDate);
  if (!match || !Number.isInteger(day) || day < 1) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const itemDate = new Date(year, month - 1, date);
  if (itemDate.getFullYear() !== year || itemDate.getMonth() !== month - 1 || itemDate.getDate() !== date) return false;
  itemDate.setDate(itemDate.getDate() + day - 1);
  return itemDate.getFullYear() === now.getFullYear()
    && itemDate.getMonth() === now.getMonth()
    && itemDate.getDate() === now.getDate();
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
