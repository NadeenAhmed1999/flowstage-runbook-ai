import { describe, expect, it } from "vitest";
import { seedEvent } from "@/components/event-context";
import { EMPTY_AI, fromStoredAiResults, isStale, mergeLoadedAi, toStoredAiResults, withResult, type AiState } from "@/lib/ai-results";
import { eventFromSaved, eventRowOf } from "@/lib/event-persist";
import { backupJson, payloadOf, serializeDraft } from "@/lib/event-draft";
import { duplicateEventInput } from "@/lib/event-list-summary";
import { scheduleHash } from "@/lib/schedule-hash";

const NOW = "2031-01-02T09:00:00.000Z";
// Invented stand-ins: only identity matters here, not the AI shapes.
const sheet = { productionSummary: "Juniper summary", timeline: [] };
const brief = { title: "Juniper speaker brief" };
const review = { summary: "Juniper review", findings: [] };
const score = { overallScore: 71 };

function filled(hash: string): AiState {
  let ai = withResult(EMPTY_AI, "runSheet", sheet, hash, NOW);
  ai = withResult(ai, "briefs.speaker", brief, hash, NOW);
  ai = withResult(ai, "aiReview", review, hash, NOW);
  return withResult(ai, "readiness", score, hash, NOW);
}

describe("AI results saved with the event", () => {
  const p = payloadOf(seedEvent);
  const hash = scheduleHash(seedEvent);

  it("round trips through the saved row with ai_results", () => {
    const row = JSON.parse(JSON.stringify(eventRowOf({ ...p, aiResults: toStoredAiResults(filled(hash), hash, NOW) }))) as ReturnType<typeof eventRowOf> & { ai_results: unknown };
    expect(row.ai_results).toMatchObject({ version: 1, scheduleHash: hash, generatedAt: NOW });
    const back = fromStoredAiResults(row.ai_results);
    expect(back.runSheet).toEqual(sheet);
    expect(back.briefs.speaker).toEqual(brief);
    expect(back.aiReview).toEqual(review);
    expect(back.readiness).toEqual(score);
    const reopened = eventFromSaved(row.event_meta, row.ops);
    for (const k of ["runSheet", "briefs.speaker", "aiReview", "readiness"] as const) expect(isStale(back, k, scheduleHash(reopened))).toBe(false);
  });

  it("round trips without ai_results, as older rows do", () => {
    expect(toStoredAiResults(EMPTY_AI, hash, NOW)).toBeNull();
    expect(eventRowOf({ ...p, aiResults: null })).toHaveProperty("ai_results", null);
    expect(eventRowOf(p)).not.toHaveProperty("ai_results");
    expect(fromStoredAiResults(null)).toEqual(EMPTY_AI);
    expect(fromStoredAiResults(undefined)).toEqual(EMPTY_AI);
    expect(fromStoredAiResults({ version: 2, scheduleHash: hash, runSheet: sheet })).toEqual(EMPTY_AI);
    expect(eventFromSaved(p.eventMeta, p.ops).name).toBe(seedEvent.name);
  });

  it("stores only the results that exist", () => {
    const stored = toStoredAiResults(withResult(EMPTY_AI, "aiReview", review, hash, NOW), hash, NOW);
    expect(stored).not.toHaveProperty("runSheet");
    expect(stored).not.toHaveProperty("briefs");
    expect(stored).not.toHaveProperty("readiness");
    expect(stored?.aiReview).toEqual(review);
  });

  it("detects results made from an older schedule and keeps their text", () => {
    const edited = { ...seedEvent, name: "Juniper Forum" };
    const now = scheduleHash(edited);
    const ai = filled(hash);
    expect(isStale(ai, "runSheet", hash)).toBe(false);
    expect(isStale(ai, "runSheet", now)).toBe(true);
    expect(isStale(ai, "briefs.speaker", now)).toBe(true);
    expect(isStale(ai, "briefs.sponsor", now)).toBe(false); // nothing generated
    expect(isStale(EMPTY_AI, "readiness", now)).toBe(false);
    expect(ai.runSheet).toEqual(sheet);
    // Refreshing one result clears only its own badge, also after save and reopen.
    const refreshed = withResult(ai, "runSheet", sheet, now, NOW);
    const back = fromStoredAiResults(JSON.parse(JSON.stringify(toStoredAiResults(refreshed, now, NOW))));
    expect(isStale(back, "runSheet", now)).toBe(false);
    expect(isStale(back, "aiReview", now)).toBe(true);
    expect(toStoredAiResults(refreshed, now, NOW)?.scheduleHash).toBe(hash);
  });

  it("falls back to the stored scheduleHash when per-result hashes are absent", () => {
    const back = fromStoredAiResults({ version: 1, scheduleHash: "older", generatedAt: NOW, runSheet: sheet });
    expect(isStale(back, "runSheet", hash)).toBe(true);
    expect(isStale(back, "runSheet", "older")).toBe(false);
  });

  it("merging loaded results never replaces newer ones in memory", () => {
    const mine = withResult(EMPTY_AI, "runSheet", { productionSummary: "newer" }, "h2", NOW);
    const merged = mergeLoadedAi(mine, filled("h1"));
    expect(merged.runSheet).toEqual({ productionSummary: "newer" });
    expect(merged.hashes["runSheet"]).toBe("h2");
    expect(merged.aiReview).toEqual(review);
    expect(merged.hashes["aiReview"]).toBe("h1");
  });

  it("a duplicate copies ai_results and stays current despite the new title", () => {
    const stored = toStoredAiResults(filled(hash), hash, NOW);
    const copy = duplicateEventInput({ ...p, aiResults: stored });
    const copyHash = scheduleHash(eventFromSaved(copy.eventMeta, copy.ops));
    expect(copyHash).not.toBe(hash);
    const back = fromStoredAiResults(copy.aiResults);
    expect(back.runSheet).toEqual(sheet);
    expect(isStale(back, "runSheet", copyHash)).toBe(false);
    expect(duplicateEventInput(p)).not.toHaveProperty("aiResults");
  });

  it("never reaches the device draft or the backup file", () => {
    expect(serializeDraft(seedEvent, "row-9", true)).not.toMatch(/ai_results|aiResults|runSheet/);
    expect(backupJson(seedEvent)).not.toMatch(/ai_results|aiResults|runSheet/);
  });
});
