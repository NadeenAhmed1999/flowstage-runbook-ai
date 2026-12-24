/**
 * Test-only: lists and checks the ids inside one saved event.
 * Id rule: an inner id is unique only within its event and its kind; the full
 * address of anything is "event id + inner id". This reports, it never rewrites.
 */
import type { OpsModel, OpsModelV1 } from "@/lib/event-model";
import type { EventMeta } from "@/lib/event-persist";

export type EventIdKind = "parts" | "items" | "people" | "rooms" | "sponsors";
export type EventIds = Record<EventIdKind, string[]>;

export function eventIds(meta: Pick<EventMeta, "sponsors">, ops: OpsModel | OpsModelV1): EventIds {
  return {
    parts: (ops.parts ?? []).map((p) => p.id),
    items: ops.items.map((i) => i.id),
    people: ops.people.map((p) => p.id),
    rooms: ops.rooms.map((r) => r.id),
    sponsors: (meta.sponsors ?? []).map((s) => s.id),
  };
}

export type DuplicateId = { kind: EventIdKind; id: string; count: number };

/** Every id that appears more than once within its kind, or is empty. An empty list means the event is clean. */
export function duplicateIds(ids: EventIds): DuplicateId[] {
  const found: DuplicateId[] = [];
  for (const kind of Object.keys(ids) as EventIdKind[]) {
    const seen = new Map<string, number>();
    for (const id of ids[kind]) seen.set(id, (seen.get(id) ?? 0) + 1);
    for (const [id, count] of seen) if (count > 1 || id.trim() === "") found.push({ kind, id, count });
  }
  return found;
}
