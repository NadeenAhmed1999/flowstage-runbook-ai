import { describe, expect, it } from "vitest";
import { previewShift } from "./running-late-dialog";
import { seedEvent } from "@/components/event-context";
import { resolveOps } from "@/lib/event-migrate";
import { eventFromSaved, pickEventMeta } from "@/lib/event-persist";
import { eventFromOps } from "@/components/event-context";
import { parseDraft, serializeDraft } from "@/lib/event-draft";

const ops = resolveOps(seedEvent);
const first = ops.items[0];
if (!first) throw new Error("Sample item required");
const items = [
  { ...first, id: "a", day: 1, start: "09:00", end: "10:00" },
  { ...first, id: "fixed", day: 1, start: "10:00", end: "11:00", pinned: true },
  { ...first, id: "parallel", day: 1, start: "10:00", end: "11:00" },
];

describe("run-of-show shift safety and persistence", () => {
  it("does not move a fixed start or its parallel slot when finishing early", () => {
    expect(previewShift(items, { itemId: "a", minutes: -15, mode: "ran-over", pinnedIds: ["fixed"] }).ok).toBe(false);
  });
  it("does not move the selected fixed start unless deliberately overridden", () => {
    const options = { itemId: "fixed", minutes: 15, mode: "started-late" as const, pinnedIds: ["fixed"] };
    expect(previewShift(items, options).ok).toBe(false);
    const result = previewShift(items, { ...options, ignorePins: true });
    if (!result.ok) throw new Error(result.reason);
    expect(result.items.find(i => i.id === "fixed")?.start).toBe("10:15");
  });
  it("does not allow finishing early to create a zero or negative duration", () => {
    expect(previewShift(items, { itemId: "a", minutes: -60, mode: "ran-over" }).ok).toBe(false);
  });
  it("checks the latest end even when the last item stays behind a fixed start", () => {
    const rows = items.map(i => i.id === "fixed" ? { ...i, start: "10:30", end: "11:30" } : i);
    const result = previewShift(rows, { itemId: "a", minutes: 15, mode: "ran-over", pinnedIds: ["fixed"], hardStop: "11:15" });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("Expected latest-end refusal");
    expect(result.shortfallMin).toBe(15);
  });
  it("retains fixed starts through stored JSON loading and device draft restoration", () => {
    const pinnedOps = { ...ops, items };
    const stored = JSON.parse(JSON.stringify(pinnedOps)) as typeof ops;
    const loaded = eventFromSaved(pickEventMeta(seedEvent), stored);
    expect(resolveOps(loaded).items.find(i => i.id === "fixed")?.pinned).toBe(true);
    const draft = parseDraft(serializeDraft(eventFromOps(seedEvent, pinnedOps), null));
    if (!draft) throw new Error("Expected a restored draft");
    expect(resolveOps(draft.event).items.find(i => i.id === "fixed")?.pinned).toBe(true);
  });
});