// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ from: vi.fn(), update: vi.fn(), insert: vi.fn(), eq: vi.fn(), select: vi.fn(), single: vi.fn() }));
// All persistence is mocked: these tests cannot reach the real backend.
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: db.from } }));

import { EventProvider, seedEvent, useEvent, type EventData } from "@/components/event-context";
import { getSavedState, resetSavedEvent, restoreSavedLink, useSavedEvent } from "@/hooks/use-saved-event";
import { parseDraft, serializeDraft, snapshotOf } from "@/lib/event-draft";
import { beginNewEvent, blankEvent, hasUnsavedEdits, isBlankEvent } from "@/lib/new-event";

const invented: EventData = { ...blankEvent(), name: "Cedar Forum", date: "2026-11-21" };
let root: Root;
let container: HTMLDivElement;
let api!: { event: EventData; setEvent: (e: EventData) => void; save: () => Promise<string> };
function Probe() {
  const { event, setEvent } = useEvent();
  const { save } = useSavedEvent();
  api = { event, setEvent, save };
  return null;
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  for (const fn of [db.from, db.update, db.insert, db.eq, db.select]) fn.mockReturnValue(db);
  db.single.mockResolvedValue({ data: { id: "new-event-id" }, error: null });
  resetSavedEvent();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<EventProvider><Probe /></EventProvider>));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });

describe("New event", () => {
  it("after starting a new event while a saved event was open, Save creates a new saved event and never overwrites the previous one", async () => {
    await act(async () => api.setEvent(invented));
    await act(async () => restoreSavedLink("previous-event-id", snapshotOf(invented)));
    expect(getSavedState().savedId).toBe("previous-event-id");

    await act(async () => api.setEvent(beginNewEvent()));
    expect(getSavedState()).toMatchObject({ savedId: null, savedSnapshot: null, status: "idle" });
    expect(isBlankEvent(api.event)).toBe(true);

    await act(async () => api.setEvent({ ...api.event, name: "Willow Summit" }));
    let id = "";
    await act(async () => { id = await api.save(); });

    expect(db.update).not.toHaveBeenCalled();
    expect(db.eq).not.toHaveBeenCalled();
    expect(db.insert).toHaveBeenCalledOnce();
    expect(db.insert.mock.calls[0]?.[0]).toMatchObject({ title: "Willow Summit" });
    expect(db.insert.mock.calls[0]?.[0]).not.toHaveProperty("id");
    expect(id).toBe("new-event-id");
    expect(getSavedState().savedId).toBe("new-event-id");
  });

  it("a blank event carries nothing over: no sessions, people, parts beyond the default, dismissed checks, actual times or Latest end", () => {
    const blank = blankEvent();
    const ops = (JSON.parse(serializeDraft(blank, null)) as { ops: Record<string, unknown> }).ops;
    expect(blank).toMatchObject({ name: "", sessions: [], speakers: [], moderators: [], breaks: [], sponsors: [], components: [], avRequirements: "" });
    expect(ops["items"]).toEqual([]);
    expect(ops["people"]).toEqual([]);
    expect(ops["latestEnd"]).toBeUndefined();
    expect(JSON.stringify(ops)).not.toContain("actualStart");
    expect(JSON.stringify(ops)).not.toContain("Meridian");
  });

  it("a blank event survives the on-device draft and is still recognised as blank, not as restored edits", () => {
    const back = parseDraft(serializeDraft(blankEvent(), null));
    expect(back).not.toBeNull();
    expect(back && isBlankEvent(back.event)).toBe(true);
    expect(back && hasUnsavedEdits(back.event, { savedId: null, savedSnapshot: null })).toBe(false);
  });

  it("asks only when there is something to lose", () => {
    const none = { savedId: null, savedSnapshot: null };
    expect(hasUnsavedEdits(seedEvent, none)).toBe(false);
    expect(hasUnsavedEdits(blankEvent(), none)).toBe(false);
    expect(hasUnsavedEdits({ ...seedEvent, name: "Renamed sample" }, none)).toBe(true);
    expect(hasUnsavedEdits({ ...blankEvent(), name: "Typed name" }, none)).toBe(true);
    expect(hasUnsavedEdits(invented, { savedId: "saved", savedSnapshot: snapshotOf(invented) })).toBe(false);
    expect(hasUnsavedEdits({ ...invented, name: "Edited" }, { savedId: "saved", savedSnapshot: snapshotOf(invented) })).toBe(true);
    expect(hasUnsavedEdits(invented, { savedId: "saved", savedSnapshot: null })).toBe(true);
  });
});
