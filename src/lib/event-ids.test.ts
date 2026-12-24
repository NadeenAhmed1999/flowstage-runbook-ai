import { describe, expect, it } from "vitest";
import { seedEvent, gccSampleEvent, eventFromOps, type EventData } from "@/components/event-context";
import { fixtureOps, FIXTURE_META } from "@/lib/test-fixture-event";
import { resolveOps } from "@/lib/event-migrate";
import { eventFromSaved, eventRowOf, pickEventMeta, type EventMeta } from "@/lib/event-persist";
import { duplicateEventInput } from "@/lib/event-list-summary";
import { parseWorkbookFile } from "@/lib/excel-io";
import { parseAgendaWorkbook } from "@/lib/import/agenda-parse";
import { masterPlanFile } from "@/lib/import/master-plan-fixture.testutil";
import { createReviewDraft, reviewReducer, reviewToEventData } from "@/lib/import/review-draft";
import type { OpsModel, OpsModelV1 } from "@/lib/event-model";
import { duplicateIds, eventIds, type EventIds } from "@/lib/event-ids.testutil";

type Row = { title: string; event_meta: EventMeta; ops: OpsModel | OpsModelV1 };
const plain = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

/** What Save writes for the event on screen, as the database would hand it back (plain JSON). */
const saveRow = (event: EventData): Row =>
  plain(eventRowOf({ title: event.name, eventMeta: pickEventMeta(event), ops: resolveOps(event) }));
const open = (row: Row) => eventFromSaved(row.event_meta, row.ops);
const idsOf = (row: Row) => eventIds(row.event_meta, row.ops);
/** Legacy session/break ids the setup page and speaker links see. */
const legacyIds = (e: EventData) => ({
  sessions: e.sessions.map((s) => s.id), breaks: e.breaks.map((b) => b.id),
  speakers: e.speakers.map((p) => p.id), moderators: e.moderators.map((p) => p.id),
  components: (e.components ?? []).map((c) => c.id),
});

/** open → save → open → save: ids must never move. Returns the ids of the first save. */
function expectStable(stored: Row): EventIds {
  const first = saveRow(open(stored));
  const second = saveRow(open(first));
  expect(idsOf(second)).toEqual(idsOf(first));
  expect(legacyIds(open(second))).toEqual(legacyIds(open(stored)));
  expect(duplicateIds(idsOf(first))).toEqual([]);
  expect(second.ops).toEqual(first.ops);
  return idsOf(first);
}

const toV1 = (o: OpsModel): OpsModelV1 => {
  const { parts: _parts, ...rest } = o;
  return { ...rest, version: 1, items: rest.items.map(({ partId: _p, ...i }) => i) };
};

async function importedMultiPartEvent(): Promise<EventData> {
  const workbook = await parseWorkbookFile(masterPlanFile());
  const parsed = parseAgendaWorkbook(workbook.fileName, workbook.sheets);
  if (!parsed) throw new Error("invented workbook did not parse");
  let draft = createReviewDraft(parsed.mapped, workbook);
  for (const part of draft.parts) draft = reviewReducer(draft, { type: "part", id: part.id, patch: { accepted: true } });
  const event = reviewToEventData(draft) as EventData;
  return { ...event, sponsors: [{ id: "sp-invented-1", name: "Invented Sponsor", placement: "Main Hall" }] };
}

describe("ids inside an event stay stable across save and reload", () => {
  it("version 1 saved event: ids survive the upgrade and two save cycles", () => {
    const meta = { ...FIXTURE_META, sponsors: [{ id: "sp-fixture-1", name: "Invented Partner", placement: "Foyer" }], components: [], avRequirements: "" } as EventMeta;
    const v1 = plain(toV1(fixtureOps));
    const stored: Row = { title: meta.name, event_meta: plain(meta), ops: v1 };
    const before = eventIds(meta, v1);
    expect(before.parts).toEqual([]);
    const after = expectStable(stored);
    expect({ ...after, parts: [] }).toEqual(before);
    expect(after.parts).toHaveLength(1);
    expect(stored.ops).toEqual(v1); // opening never rewrites what was stored
  });

  it("version 2 event with several parts and sponsors", () => {
    const stored = saveRow(gccSampleEvent);
    expect(idsOf(stored).parts.length).toBeGreaterThan(1);
    expect(idsOf(stored).sponsors.length).toBeGreaterThan(0);
    expect(expectStable(stored)).toEqual(idsOf(stored));
    expect(expectStable(saveRow(seedEvent))).toEqual(idsOf(saveRow(seedEvent)));
  });

  it("imported multi-part event", async () => {
    const stored = saveRow(await importedMultiPartEvent());
    const ids = idsOf(stored);
    expect(ids.parts.length).toBeGreaterThan(1);
    expect(ids.items.length).toBeGreaterThan(5);
    expect(ids.people.length).toBeGreaterThan(0);
    expect(expectStable(stored)).toEqual(ids);
  });
});

describe("duplicated event", () => {
  it("keeps every inner id under a new event id and still loads and saves", () => {
    const source = saveRow(gccSampleEvent);
    const copy = duplicateEventInput({ title: source.title, eventMeta: source.event_meta, ops: source.ops as OpsModel });
    const copyRow: Row = plain({ title: copy.title, event_meta: copy.eventMeta, ops: copy.ops });
    expect(copy.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(idsOf(copyRow)).toEqual(idsOf(source));
    expect(expectStable(copyRow)).toEqual(idsOf(source));
    // Same inner ids in two events: only "event id + inner id" tells them apart.
    const address = (eventId: string, ids: EventIds) => ids.items.map((id) => `${eventId}/${id}`);
    const all = [...address("source-event", idsOf(source)), ...address(copy.id!, idsOf(copyRow))];
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("duplicate id report (test-only)", () => {
  it("clean events report nothing", () => {
    for (const e of [seedEvent, gccSampleEvent, eventFromOps({ ...FIXTURE_META, sponsors: [], components: [], avRequirements: "" } as EventMeta, fixtureOps)]) {
      expect(duplicateIds(idsOf(saveRow(e)))).toEqual([]);
    }
  });

  it("reports repeated and empty ids by kind without changing the event", () => {
    const row = saveRow(seedEvent);
    const ops = plain(row.ops) as OpsModel;
    const [item, person] = [ops.items[0]!, ops.people[0]!];
    ops.items.push({ ...item });
    ops.people.push({ ...person, name: "Invented Twin" }, { ...person, id: "" });
    const snapshot = plain(ops);
    expect(duplicateIds(eventIds(row.event_meta, ops))).toEqual([
      { kind: "items", id: item.id, count: 2 },
      { kind: "people", id: person.id, count: 2 },
      { kind: "people", id: "", count: 1 },
    ]);
    expect(ops).toEqual(snapshot);
  });

  it("the same id in two kinds is not a duplicate", () => {
    expect(duplicateIds({ parts: ["a"], items: ["a"], people: ["a"], rooms: [], sponsors: [] })).toEqual([]);
  });
});
