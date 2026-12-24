import { describe, expect, it } from "vitest";
import { confirmed, notRequired, unknown, type Room } from "@/lib/event-model";
import type { Conflict } from "@/lib/conflicts";
import { sampleOps } from "@/lib/sample-summit-event";
import {
  filterScheduleDay,
  groupChecksBySeverity,
  jumpTarget,
  missingItemFields,
  normalizeDocumentTab,
  scheduleDays,
  venueRoomsSummary,
} from "@/lib/run-of-show-view";

const item = sampleOps.items[0];
if (!item) throw new Error("The sample needs a programme item");

describe("document tabs", () => {
  it("accepts known tabs and falls back to Schedule", () => {
    expect(normalizeDocumentTab("checks")).toBe("checks");
    expect(normalizeDocumentTab("briefs")).toBe("briefs");
    expect(normalizeDocumentTab("unknown")).toBe("schedule");
    expect(normalizeDocumentTab(undefined)).toBe("schedule");
  });
});

describe("automatic check grouping", () => {
  it("keeps severity groups separate", () => {
    const checks = [
      { id: "h", severity: "high" },
      { id: "m1", severity: "medium" },
      { id: "l", severity: "low" },
      { id: "m2", severity: "medium" },
    ] as Conflict[];
    const groups = groupChecksBySeverity(checks);
    expect(groups.high.map((check) => check.id)).toEqual(["h"]);
    expect(groups.medium.map((check) => check.id)).toEqual(["m1", "m2"]);
    expect(groups.low.map((check) => check.id)).toEqual(["l"]);
  });
});

describe("collapsed card completeness", () => {
  it("lists only fields that are actually missing", () => {
    expect(missingItemFields({ ...item, room: unknown(), av: unknown(), owner: unknown() })).toEqual(["room", "AV", "owner"]);
    expect(missingItemFields({ ...item, room: confirmed("Main"), av: notRequired(), owner: confirmed("Avery") })).toEqual([]);
    expect(missingItemFields({ ...item, room: confirmed("Main"), av: confirmed([]), owner: confirmed("Avery") })).toEqual(["AV"]);
  });
});

describe("compact venue summary", () => {
  it("uses short empty labels", () => {
    expect(venueRoomsSummary(sampleOps)).toBe("Venue: not set · Rooms: none");
  });

  it("names the venue and rooms that exist", () => {
    const room: Room = {
      id: "main",
      name: "Main Hall",
      purpose: "plenary",
      capacity: confirmed(300),
      layout: unknown(),
      stage: unknown(),
      equipmentState: "unknown",
      equipment: [],
    };
    expect(venueRoomsSummary({
      ...sampleOps,
      venue: { name: confirmed("Convention Centre") },
      rooms: [room],
    })).toBe("Venue: Convention Centre · Rooms: Main Hall");
  });
});

describe("day filtering and jump target", () => {
  const items = [
    { ...item, id: "d1", day: 1, start: "09:00", end: "10:00" },
    { ...item, id: "current", day: 2, start: "09:00", end: "10:00" },
    { ...item, id: "next", day: 2, start: "10:30", end: "11:00" },
  ];
  const now = new Date(2026, 11, 2, 9, 30);

  it("lists and filters only days that exist", () => {
    expect(scheduleDays(items)).toEqual([1, 2]);
    expect(filterScheduleDay(items, 2).map((entry) => entry.id)).toEqual(["current", "next"]);
    expect(filterScheduleDay(items, "all")).toHaveLength(3);
  });

  it("jumps to the current session on its real calendar day", () => {
    expect(jumpTarget(items, "all", "2026-12-01", now)?.id).toBe("current");
    expect(jumpTarget(items, 2, "2026-12-01", new Date(2026, 11, 2, 10, 15))?.id).toBe("next");
  });

  it("uses the first visible session outside the event date", () => {
    expect(jumpTarget(items, 2, "2026-12-01", new Date(2026, 11, 3, 9, 30))?.id).toBe("current");
    expect(jumpTarget(items, 3, "2026-12-01", now)).toBeUndefined();
  });
});
