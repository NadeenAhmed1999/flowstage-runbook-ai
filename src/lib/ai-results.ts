import type { RunSheet } from "@/lib/generate-run-sheet.functions";
import type { Briefing, BriefingAudience } from "@/lib/generate-briefing.functions";
import type { SmartReview } from "@/lib/smart-review.functions";
import type { ReadinessReport } from "@/lib/readiness-score.functions";

/**
 * AI results kept with a saved event (events.ai_results). They live in memory and in the
 * account only: never in the device draft, the backup file or Excel/Word exports.
 */
export type AiKind = "runSheet" | "aiReview" | "readiness" | `briefs.${BriefingAudience}`;
export type AiBriefs = Partial<Record<BriefingAudience, Briefing>>;

export type AiState = {
  runSheet: RunSheet | null;
  briefs: AiBriefs;
  aiReview: SmartReview | null;
  readiness: ReadinessReport | null;
  /** Schedule hash each result was made from. */
  hashes: Record<string, string>;
  generatedAt: string | null;
};

export type StoredAiResults = {
  version: 1;
  /** Hash of the schedule the results were made from (the oldest one when they differ). */
  scheduleHash: string;
  generatedAt: string;
  runSheet?: RunSheet;
  briefs?: AiBriefs;
  aiReview?: SmartReview;
  readiness?: ReadinessReport;
  /** Per-result schedule hash, for results made at different times. */
  hashes?: Record<string, string>;
};

export const EMPTY_AI: AiState = { runSheet: null, briefs: {}, aiReview: null, readiness: null, hashes: {}, generatedAt: null };

const briefKind = (a: string): AiKind => `briefs.${a}` as AiKind;

function kindsOf(ai: AiState): AiKind[] {
  const kinds: AiKind[] = [];
  if (ai.runSheet) kinds.push("runSheet");
  if (ai.aiReview) kinds.push("aiReview");
  if (ai.readiness) kinds.push("readiness");
  for (const a of Object.keys(ai.briefs)) kinds.push(briefKind(a));
  return kinds;
}

export function hasAiResults(ai: AiState): boolean {
  return kindsOf(ai).length > 0;
}

/** True when this result exists and was made from a different schedule than the current one. */
export function isStale(ai: AiState, kind: AiKind, currentHash: string): boolean {
  if (!kindsOf(ai).includes(kind)) return false;
  return (ai.hashes[kind] ?? currentHash) !== currentHash;
}

/** Record one result together with the schedule hash it was made from. Null removes it. */
export function withResult(ai: AiState, kind: AiKind, value: unknown, madeFromHash: string, now: string): AiState {
  const next: AiState = { ...ai, briefs: { ...ai.briefs }, hashes: { ...ai.hashes } };
  if (kind === "runSheet") next.runSheet = (value as RunSheet | null) ?? null;
  else if (kind === "aiReview") next.aiReview = (value as SmartReview | null) ?? null;
  else if (kind === "readiness") next.readiness = (value as ReadinessReport | null) ?? null;
  else {
    const audience = kind.slice("briefs.".length) as BriefingAudience;
    if (value) next.briefs[audience] = value as Briefing;
    else delete next.briefs[audience];
  }
  if (value) {
    next.hashes[kind] = madeFromHash;
    next.generatedAt = now;
  } else delete next.hashes[kind];
  return next;
}

/** What goes into events.ai_results; null when nothing has been generated. */
export function toStoredAiResults(ai: AiState, currentHash: string, now: string): StoredAiResults | null {
  const kinds = kindsOf(ai);
  if (kinds.length === 0) return null;
  const hashes: Record<string, string> = {};
  for (const k of kinds) hashes[k] = ai.hashes[k] ?? currentHash;
  const stale = kinds.find((k) => hashes[k] !== currentHash);
  return {
    version: 1,
    scheduleHash: stale ? (hashes[stale] ?? currentHash) : currentHash,
    generatedAt: ai.generatedAt ?? now,
    ...(ai.runSheet ? { runSheet: ai.runSheet } : {}),
    ...(Object.keys(ai.briefs).length > 0 ? { briefs: ai.briefs } : {}),
    ...(ai.aiReview ? { aiReview: ai.aiReview } : {}),
    ...(ai.readiness ? { readiness: ai.readiness } : {}),
    hashes,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** Read a stored value back into memory. Null, older rows and unknown shapes give no results. */
export function fromStoredAiResults(raw: unknown): AiState {
  if (!isObj(raw) || raw["version"] !== 1 || typeof raw["scheduleHash"] !== "string") return EMPTY_AI;
  const base = raw["scheduleHash"];
  const stored = isObj(raw["hashes"]) ? raw["hashes"] : {};
  const ai: AiState = {
    runSheet: isObj(raw["runSheet"]) ? (raw["runSheet"] as unknown as RunSheet) : null,
    aiReview: isObj(raw["aiReview"]) ? (raw["aiReview"] as unknown as SmartReview) : null,
    readiness: isObj(raw["readiness"]) ? (raw["readiness"] as unknown as ReadinessReport) : null,
    briefs: {},
    hashes: {},
    generatedAt: typeof raw["generatedAt"] === "string" ? raw["generatedAt"] : null,
  };
  if (isObj(raw["briefs"])) {
    for (const [a, b] of Object.entries(raw["briefs"])) if (isObj(b)) ai.briefs[a as BriefingAudience] = b as unknown as Briefing;
  }
  for (const k of kindsOf(ai)) {
    const h = stored[k];
    ai.hashes[k] = typeof h === "string" ? h : base;
  }
  return ai;
}

/** Fill in results loaded from the account without replacing anything generated since. */
export function mergeLoadedAi(current: AiState, loaded: AiState): AiState {
  const have = new Set<string>(kindsOf(current));
  let next = current;
  for (const k of kindsOf(loaded)) {
    if (have.has(k)) continue;
    const value = k === "runSheet" ? loaded.runSheet : k === "aiReview" ? loaded.aiReview : k === "readiness" ? loaded.readiness : loaded.briefs[k.slice("briefs.".length) as BriefingAudience];
    next = withResult(next, k, value, loaded.hashes[k] ?? "", next.generatedAt ?? loaded.generatedAt ?? "");
  }
  return next === current ? current : { ...next, generatedAt: current.generatedAt ?? loaded.generatedAt };
}

/** For a copy whose schedule is the same but whose hash differs (the title gains "(copy)"). */
export function rehashStored(raw: unknown, fromHash: string, toHash: string): unknown {
  if (!isObj(raw) || typeof raw["scheduleHash"] !== "string") return raw ?? null;
  const swap = (h: unknown) => (h === fromHash ? toHash : h);
  const hashes = isObj(raw["hashes"]) ? Object.fromEntries(Object.entries(raw["hashes"]).map(([k, h]) => [k, swap(h)])) : undefined;
  return { ...raw, scheduleHash: swap(raw["scheduleHash"]), ...(hashes ? { hashes } : {}) };
}
