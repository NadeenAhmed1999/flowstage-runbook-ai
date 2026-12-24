import type { OpsModel } from "@/lib/event-model";

/**
 * "Latest end" per day for the Live page. Stored on the operational model
 * (`ops.latestEnd`, keyed by day number), so it travels with the device draft
 * and the saved event. Events stored before this field existed have none.
 */
export function latestEndByDay(ops: Pick<OpsModel, "latestEnd">): Record<number, string> {
  const out: Record<number, string> = {};
  for (const [day, time] of Object.entries(ops.latestEnd ?? {})) {
    if (typeof time === "string" && /^\d{2}:\d{2}$/.test(time)) out[Number(day)] = time;
  }
  return out;
}

/** Set or clear (empty string) one day's latest end. The field is dropped when no day has one. */
export function setLatestEnd(ops: OpsModel, day: number, time: string): OpsModel {
  const { latestEnd: prev, ...rest } = ops;
  const next = Object.fromEntries(Object.entries(prev ?? {}).filter(([d]) => d !== String(day)));
  if (time) next[String(day)] = time;
  return Object.keys(next).length ? { ...rest, latestEnd: next } : rest;
}
