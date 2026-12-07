import { describe, expect, it } from "vitest";
import { eventFromOps, seedEvent } from "@/components/event-context";
import { backupJson, parseBackup, parseDraft, serializeDraft } from "@/lib/event-draft";
import { resolveOps } from "@/lib/event-migrate";
import { eventFromSaved, pickEventMeta } from "@/lib/event-persist";
import type { ProgrammeItem } from "@/lib/event-model";
import { clearActuals, finishItem, lateBy, nowHHMM, startItem } from "@/lib/live-log";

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
