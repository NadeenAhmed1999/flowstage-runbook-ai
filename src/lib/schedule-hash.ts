import type { EventData } from "@/components/event-context";
import { resolveOps } from "@/lib/event-migrate";

/** JSON with object keys sorted at every level, so key order never changes the result. */
function canonical(v: unknown): string {
  return JSON.stringify(v, (_k, val: unknown) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : val,
  );
}

/** Stable, synchronous 53-bit hash (cyrb53) of any JSON-like value, as hex. */
export function stableHash(value: unknown): string {
  const s = canonical(value) ?? "";
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}

/** The schedule content AI results are made from: event title and dates, plus every item's day, times, title, room and people. */
export function scheduleContent(e: EventData) {
  const ops = resolveOps(e);
  const name = new Map(ops.people.map((p) => [p.id, p.name]));
  const names = (ids: string[] | undefined) => (ids ?? []).map((id) => name.get(id) ?? id);
  const items = ops.items
    .map((i) => ({
      id: i.id,
      day: i.day,
      start: i.start,
      end: i.end,
      title: i.title,
      room: i.room.value ?? "",
      speakers: names(i.speakers.value),
      moderators: names(i.moderators.value),
      chairs: names(i.chairs.value),
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { title: e.name, date: e.date, endDate: e.endDate ?? "", items };
}

/** Changes whenever the schedule content changes; identical content always gives the same value. */
export function scheduleHash(e: EventData): string {
  return stableHash(scheduleContent(e));
}
