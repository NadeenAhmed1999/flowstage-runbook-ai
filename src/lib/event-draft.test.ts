import { describe, expect, it } from "vitest";
import { eventFromOps, seedEvent, type EventData } from "@/components/event-context";
import { legacySignature, legacyToOps, resolveOps } from "@/lib/event-migrate";
import { eventFromSaved } from "@/lib/event-persist";
import { backupFilename, backupJson, parseBackup, parseDraft, payloadOf, serializeDraft, snapshotOf } from "@/lib/event-draft";
import { assertRowsUpdated, SAVE_FAILED_MESSAGE } from "@/lib/event-store";

const edited: EventData = { ...seedEvent, name: "Lakeside Product Forum", date: "2031-04-02" };

describe("device draft", () => {
  it("round-trips an edited event with its saved link", () => {
    const d = parseDraft(serializeDraft(edited, "row-123"));
    expect(d?.savedId).toBe("row-123");
    expect(d && snapshotOf(d.event)).toBe(snapshotOf(edited));
    expect(d?.event.name).toBe("Lakeside Product Forum");
  });
  it("ignores missing, corrupt, wrong-shape and seed-identical drafts", () => {
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft("{not json")).toBeNull();
    expect(parseDraft(JSON.stringify({ title: "x" }))).toBeNull();
    expect(parseDraft(serializeDraft(seedEvent, null))).toBeNull();
  });
});

describe("save result check", () => {
  it("treats zero updated rows as a failed save", () => {
    expect(() => assertRowsUpdated([])).toThrow(SAVE_FAILED_MESSAGE);
    expect(() => assertRowsUpdated(null)).toThrow(SAVE_FAILED_MESSAGE);
    expect(() => assertRowsUpdated([{ id: "a" }])).not.toThrow();
  });
});

describe("backup file", () => {
  it("exports and re-imports the same event", () => {
    expect(snapshotOf(parseBackup(backupJson(edited)))).toBe(snapshotOf(edited));
    expect(backupFilename(edited)).toBe("lakeside-product-forum-backup.json");
  });
  it("rejects bad files with a clear error", () => {
    expect(() => parseBackup("hello")).toThrow(/valid FlowStage backup/);
    expect(() => parseBackup(JSON.stringify({ title: "x", eventMeta: {}, ops: {} }))).toThrow(/valid FlowStage backup/);
  });
});

describe("fixed starts and live times survive every reload path", () => {
  const first = seedEvent.ops?.items[0];
  if (!first) throw new Error("sample event has no items");
  const marked: EventData = eventFromOps(seedEvent, {
    ...resolveOps(seedEvent),
    items: resolveOps(seedEvent).items.map((i) => (i.id === first.id ? { ...i, pinned: true, actualStart: "09:02", actualEnd: "09:31" } : i)),
  });
  const kept = (e: EventData) => {
    const i = resolveOps(e).items.find((x) => x.id === first.id);
    return [i?.pinned, i?.actualStart, i?.actualEnd];
  };

  it("legacyToOps keeps them when an unrelated field changes the signature", () => {
    const sessionId = marked.sessions.find((s) => s.id !== (first.origin?.id ?? first.id))?.id;
    const retitled: EventData = { ...marked, sessions: marked.sessions.map((s) => (s.id === sessionId ? { ...s, title: `${s.title} (updated)` } : s)) };
    expect(retitled.ops?.legacySignature).not.toBe(legacySignature(retitled));
    expect(kept(retitled)).toEqual([true, "09:02", "09:31"]);
    expect(kept({ ...legacyToOpsEvent(retitled) })).toEqual([true, "09:02", "09:31"]);
  });
  it("device draft round trip keeps them", () => {
    const d = parseDraft(serializeDraft(marked, null));
    expect(d && kept(d.event)).toEqual([true, "09:02", "09:31"]);
  });
  it("saved payload round trip keeps them", () => {
    const p = JSON.parse(JSON.stringify(payloadOf(marked))) as ReturnType<typeof payloadOf>;
    expect(kept(eventFromSaved(p.eventMeta, p.ops))).toEqual([true, "09:02", "09:31"]);
  });
  it("a saved event stays on the device and reloads as saved, not as an unsaved draft", () => {
    const d = parseDraft(serializeDraft(marked, "row-9", true));
    expect(d?.saved).toBe(true);
    expect(d?.savedId).toBe("row-9");
    expect(d && kept(d.event)).toEqual([true, "09:02", "09:31"]);
    expect(parseDraft(serializeDraft(marked, "row-9"))?.saved).toBe(false);
    expect(parseDraft(serializeDraft(marked, null, true))?.saved).toBe(false);
  });
});

function legacyToOpsEvent(e: EventData): EventData {
  return { ...e, ops: legacyToOps(e, e.ops) };
}
