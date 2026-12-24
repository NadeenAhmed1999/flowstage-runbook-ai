import { describe, expect, it } from "vitest";
import { eventFromOps, seedEvent, type EventData } from "@/components/event-context";
import { legacySignature, legacyToOps, resolveOps } from "@/lib/event-migrate";
import { eventFromSaved } from "@/lib/event-persist";
import { backupFilename, backupJson, parseBackup, parseDraft, payloadOf, serializeDraft, snapshotOf } from "@/lib/event-draft";
import { assertRowsUpdated, SAVE_FAILED_MESSAGE } from "@/lib/event-store";
import { latestEndByDay, setLatestEnd } from "@/lib/latest-end";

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

describe("latest end per day is stored with the event (ops.latestEnd)", () => {
  const withEnd: EventData = eventFromOps(seedEvent, setLatestEnd(resolveOps(seedEvent), 2, "18:00"));

  it("sets, replaces and clears one day without touching the others", () => {
    const ops = setLatestEnd(setLatestEnd(resolveOps(seedEvent), 2, "18:00"), 3, "17:30");
    expect(latestEndByDay(ops)).toEqual({ 2: "18:00", 3: "17:30" });
    expect(latestEndByDay(setLatestEnd(ops, 2, "19:15"))).toEqual({ 2: "19:15", 3: "17:30" });
    expect(latestEndByDay(setLatestEnd(ops, 2, ""))).toEqual({ 3: "17:30" });
    expect("latestEnd" in setLatestEnd(setLatestEnd(ops, 2, ""), 3, "")).toBe(false);
  });
  it("device draft round trip keeps it (refresh while signed out)", () => {
    const d = parseDraft(serializeDraft(withEnd, null));
    expect(d && latestEndByDay(resolveOps(d.event))).toEqual({ 2: "18:00" });
  });
  it("saved payload round trip keeps it (save, then reopen)", () => {
    const p = JSON.parse(JSON.stringify(payloadOf(withEnd))) as ReturnType<typeof payloadOf>;
    expect(latestEndByDay(resolveOps(eventFromSaved(p.eventMeta, p.ops)))).toEqual({ 2: "18:00" });
  });
  it("survives a schedule edit that re-derives the operational model", () => {
    const first = withEnd.sessions[0];
    if (!first) throw new Error("sample event has no sessions");
    const retitled: EventData = { ...withEnd, sessions: withEnd.sessions.map((s) => (s.id === first.id ? { ...s, title: `${s.title} (updated)` } : s)) };
    expect(latestEndByDay(resolveOps(retitled))).toEqual({ 2: "18:00" });
  });
  it("an older saved event without the field loads with no latest end", () => {
    const p = JSON.parse(JSON.stringify(payloadOf(seedEvent))) as ReturnType<typeof payloadOf>;
    expect("latestEnd" in p.ops).toBe(false);
    expect(latestEndByDay(resolveOps(eventFromSaved(p.eventMeta, p.ops)))).toEqual({});
  });
  it("is not carried into the sample, so Start over clears it", () => {
    expect(latestEndByDay(resolveOps(seedEvent))).toEqual({});
    expect(snapshotOf(withEnd)).not.toBe(snapshotOf(seedEvent));
  });
});
