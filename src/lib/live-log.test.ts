import { describe, expect, it } from "vitest";
import { eventFromOps, seedEvent } from "@/components/event-context";
import { backupJson, parseBackup, parseDraft, serializeDraft } from "@/lib/event-draft";
import { resolveOps } from "@/lib/event-migrate";
import { eventFromSaved, pickEventMeta } from "@/lib/event-persist";
import type { ProgrammeItem } from "@/lib/event-model";
import { clearActuals, finishItem, isItemToday, lateBy, nowHHMM, selectLiveView, startItem } from "@/lib/live-log";

const ops = resolveOps(seedEvent);
const first = ops.items[0];
if (!first) throw new Error("Sample item required");
const item: ProgrammeItem = { ...first, id: "live", start: "09:00", end: "10:00", status: "planned" };
const other: ProgrammeItem = { ...first, id: "other", start: "10:00", end: "11:00", status: "ready" };
const items = [item, other];

describe("live log", () => {
  it("formats the device-local hour and minute", () => {
    expect(nowHHMM(new Date(2031, 3, 2, 9, 5))).toBe("09:05");
    expect(nowHHMM(new Date(2031, 3, 2, 18, 45))).toBe("18:45");
  });

  it("starts only the selected item", () => {
    const result = startItem(items, "live", "09:07");
    expect(result[0]).toMatchObject({ actualStart: "09:07", status: "in_progress" });
    expect(result[1]).toBe(other);
  });

  it("finishes an item and keeps its actual start", () => {
    const result = finishItem(startItem(items, "live", "09:07"), "live", "10:12");
    expect(result[0]).toMatchObject({ actualStart: "09:07", actualEnd: "10:12", status: "complete" });
  });

  it("uses the scheduled start when finishing an item that was never started", () => {
    const result = finishItem(items, "live", "10:12");
    expect(result[0]).toMatchObject({ actualStart: "09:00", actualEnd: "10:12", status: "complete" });
  });

  it("matches only the item's real calendar day to today", () => {
    const now = new Date(2026, 11, 7, 12, 0);
    expect(isItemToday("2026-12-07", 1, now)).toBe(true);
    expect(isItemToday("2026-12-06", 2, now)).toBe(true);
    expect(isItemToday("2026-12-08", 1, now)).toBe(false);
    expect(isItemToday("2026-12-07", 2, now)).toBe(false);
  });

  it("rejects missing, invalid and non-ISO event start dates", () => {
    const now = new Date(2026, 11, 7, 12, 0);
    expect(isItemToday("", 1, now)).toBe(false);
    expect(isItemToday("07/12/2026", 1, now)).toBe(false);
    expect(isItemToday("2026-02-30", 1, now)).toBe(false);
    expect(isItemToday("2026-12-07", 0, now)).toBe(false);
  });

  it("reports late, early and on-time differences", () => {
    expect(lateBy(item, "start", "09:07")).toBe(7);
    expect(lateBy(item, "start", "08:55")).toBe(-5);
    expect(lateBy(item, "start", "09:00")).toBe(0);
    expect(lateBy(item, "end", "10:12")).toBe(12);
    expect(lateBy(item, "end", "09:50")).toBe(-10);
    expect(lateBy(item, "end", "10:00")).toBe(0);
  });

  it("clears actual times and returns the item to planned", () => {
    const finished = finishItem(startItem(items, "live", "09:07"), "live", "10:12");
    const result = clearActuals(finished, "live");
    expect(result[0]).not.toHaveProperty("actualStart");
    expect(result[0]).not.toHaveProperty("actualEnd");
    expect(result[0]?.status).toBe("planned");
  });

  it("does not mutate the input array or its items", () => {
    const before = structuredClone(items);
    startItem(items, "live", "09:07");
    finishItem(items, "live", "10:12");
    clearActuals(items, "live");
    expect(items).toEqual(before);
  });

  it("keeps actual times through saved events, device drafts and backups", () => {
    const loggedItems = finishItem(startItem(ops.items, first.id, "09:07"), first.id, "10:12");
    const loggedOps = { ...ops, items: loggedItems };
    const saved = eventFromSaved(pickEventMeta(seedEvent), loggedOps);
    expect(resolveOps(saved).items.find(i => i.id === first.id)).toMatchObject({ actualStart: "09:07", actualEnd: "10:12" });

    const event = eventFromOps(seedEvent, loggedOps);
    const draft = parseDraft(serializeDraft(event, null));
    expect(draft && resolveOps(draft.event).items.find(i => i.id === first.id)).toMatchObject({ actualStart: "09:07", actualEnd: "10:12" });
    expect(resolveOps(parseBackup(backupJson(event))).items.find(i => i.id === first.id)).toMatchObject({ actualStart: "09:07", actualEnd: "10:12" });
  });
});

describe("selectLiveView", () => {
  const mk = (id: string, start: string, extra: Partial<ProgrammeItem> = {}): ProgrammeItem => ({ ...first, id, day: 1, start, end: start, status: "planned", ...extra });
  const day = [mk("c", "11:00"), mk("a", "09:00"), mk("b1", "10:00"), mk("b2", "10:00", { pinned: true }), mk("x", "09:00", { day: 2 })];
  const ids = (list: ProgrammeItem[]) => list.map(i => i.id);

  it("nothing started: next is the earliest item", () => {
    const v = selectLiveView(day, 1);
    expect([ids(v.now), ids(v.next), ids(v.later), ids(v.done)]).toEqual([[], ["a"], ["b1", "b2", "c"], []]);
  });
  it("one in progress", () => {
    const v = selectLiveView(day.map(i => i.id === "a" ? { ...i, status: "in_progress" as const } : i), 1);
    expect(ids(v.now)).toEqual(["a"]);
    expect(ids(v.next)).toEqual(["b1", "b2"]);
  });
  it("parallel tracks starting together show together, pinned listed normally", () => {
    const v = selectLiveView(day.map(i => i.id === "a" ? { ...i, status: "complete" as const } : i), 1);
    expect(ids(v.next)).toEqual(["b1", "b2"]);
    expect(ids(v.later)).toEqual(["c"]);
    expect(ids(v.done)).toEqual(["a"]);
  });
  it("all complete", () => {
    const v = selectLiveView(day.map(i => ({ ...i, status: "complete" as const })), 1);
    expect([v.now.length, v.next.length, v.later.length, v.done.length]).toEqual([0, 0, 0, 4]);
  });
  it("ignores other days", () => {
    expect(ids(selectLiveView(day, 2).next)).toEqual(["x"]);
  });
});
