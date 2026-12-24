import { describe, expect, it } from "vitest";
import { seedEvent, eventFromOps, type EventData } from "@/components/event-context";
import { resolveOps } from "@/lib/event-migrate";
import { scheduleHash, stableHash } from "@/lib/schedule-hash";

function withFirstItem(e: EventData, patch: Record<string, unknown>): EventData {
  const ops = resolveOps(e);
  return eventFromOps(e, { ...ops, items: ops.items.map((i, n) => (n === 0 ? { ...i, ...patch } : i)) });
}

describe("schedule hash", () => {
  it("gives the same hash for the same input", () => {
    expect(scheduleHash(seedEvent)).toBe(scheduleHash(structuredClone(seedEvent)));
    expect(scheduleHash(seedEvent)).toMatch(/^[0-9a-f]{14}$/);
  });
  it("changes when a start time changes", () => {
    const first = resolveOps(seedEvent).items[0];
    if (!first) throw new Error("Fixture needs an item");
    const moved = withFirstItem(seedEvent, { start: first.start === "06:01" ? "06:02" : "06:01" });
    expect(scheduleHash(moved)).not.toBe(scheduleHash(seedEvent));
  });
  it("changes with the title, the event name and the date", () => {
    const base = scheduleHash(seedEvent);
    expect(scheduleHash(withFirstItem(seedEvent, { title: "Juniper welcome" }))).not.toBe(base);
    expect(scheduleHash({ ...seedEvent, name: "Juniper Forum" })).not.toBe(base);
    expect(scheduleHash({ ...seedEvent, date: "2031-01-02" })).not.toBe(base);
  });
  it("ignores fields that are not schedule content", () => {
    expect(scheduleHash(withFirstItem(seedEvent, { pinned: true, actualStart: "09:02", status: "in_progress" }))).toBe(scheduleHash(seedEvent));
  });
  it("does not depend on key order", () => {
    expect(stableHash({ a: 1, b: { c: [1, 2], d: "x" } })).toBe(stableHash({ b: { d: "x", c: [1, 2] }, a: 1 }));
    expect(stableHash({ a: 1, b: 2 })).not.toBe(stableHash({ a: 2, b: 1 }));
  });
});
