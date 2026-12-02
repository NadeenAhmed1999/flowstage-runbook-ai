/**
 * "Running late" helper: moves the rest of a day's programme by a number of minutes.
 * Pure and framework-free so it can be tested and reused by any screen.
 *
 *  - mode "ran-over":     the chosen item keeps its start, its end moves by `minutes`,
 *                         and every later item (start at or after the chosen item's original end) moves too.
 *  - mode "started-late": the chosen item and every item starting at or after its start move by `minutes`.
 *  - pinnedIds:           items with a fixed start. They never move. The delay is absorbed in the time
 *                         before the first pinned item (free gaps, then breaks, then, if allowed, trimming
 *                         sessions). If that is not enough the call fails and says how many minutes are
 *                         missing, so nothing is changed silently. Items after a pin are untouched.
 *                         If several items share a start time and one is pinned, the whole slot is pinned.
 *  - absorbIntoBreaks:    without a pin, win time back by shortening later breaks (never below minBreakMin).
 *  - hardStop:            latest allowed end of the day (HH:MM). Default 23:59.
 *  - ignorePins:          deliberate override: shift pinned items as well.
 * Items on other days never move. Moved items are marked "delayed" unless already complete.
 */
import { fromMin, toMin, type ProgrammeItem } from "./event-model";

export type ShiftMode = "ran-over" | "started-late";

export type ShiftOptions = {
  itemId: string;
  minutes: number;
  mode: ShiftMode;
  pinnedIds?: string[];
  ignorePins?: boolean;
  absorbIntoBreaks?: boolean;
  allowTrimSessions?: boolean;
  minBreakMin?: number;
  minSessionMin?: number;
  hardStop?: string;
};

export type Cut = { id: string; minutes: number; kind: "break" | "session" };

export type ShiftResult =
  | { ok: true; items: ProgrammeItem[]; movedIds: string[]; recoveredMin: number; cuts: Cut[]; gapAbsorbedMin: number }
  | { ok: false; reason: string; shortfallMin?: number; blockedBy?: string };

type Slot = { start: number; end: number };

export function shiftFollowing(items: ProgrammeItem[], opts: ShiftOptions): ShiftResult {
  const target = items.find(i => i.id === opts.itemId);
  if (!target) return { ok: false, reason: "That item no longer exists." };
  const minutes = Math.round(opts.minutes);
  if (!Number.isFinite(minutes) || minutes === 0) return { ok: false, reason: "Enter a number of minutes." };
  if (Math.abs(minutes) > 480) return { ok: false, reason: "Shifts are limited to 8 hours." };

  const endOfDay = opts.hardStop ? toMin(opts.hardStop) : 23 * 60 + 59;
  const minBreak = Math.max(0, opts.minBreakMin ?? 10);
  const minSession = Math.max(5, opts.minSessionMin ?? 20);
  const pinned = new Set(opts.ignorePins ? [] : opts.pinnedIds ?? []);
  const tStart = toMin(target.start);
  const tEnd = toMin(target.end);
  const threshold = opts.mode === "ran-over" ? tEnd : tStart;
  const following = items.filter(i => i.day === target.day && i.id !== target.id && toMin(i.start) >= threshold);

  const next = new Map<string, Slot>();
  next.set(target.id, opts.mode === "ran-over" ? { start: tStart, end: tEnd + minutes } : { start: tStart + minutes, end: tEnd + minutes });

  const groups = new Map<number, ProgrammeItem[]>();
  for (const i of following) groups.set(toMin(i.start), [...(groups.get(toMin(i.start)) ?? []), i]);
  const starts = [...groups.keys()].sort((a, b) => a - b);
  const pinStart = starts.find(s => (groups.get(s) ?? []).some(i => pinned.has(i.id)));
  const hasPin = pinStart !== undefined && minutes > 0;

  const cuts: Cut[] = [];
  let shift = minutes;
  let recovered = 0;
  let gapAbsorbed = 0;
  let prevEnd = tEnd;

  const roomOf = (item: ProgrammeItem) => {
    const dur = toMin(item.end) - toMin(item.start);
    if (item.type === "break") return Math.max(0, dur - minBreak);
    if (!opts.allowTrimSessions) return 0;
    return Math.max(0, Math.min(Math.floor(dur * 0.25), dur - minSession));
  };

  for (const start of starts) {
    const group = groups.get(start) ?? [];
    if (hasPin && start === pinStart) {
      // Terminal slot: whatever gap is left before the pin absorbs the rest; the pin itself stays.
      const gap = Math.max(0, start - (prevEnd + 0));
      const take = Math.min(shift, gap);
      shift -= take; gapAbsorbed += take;
      if (shift > 0) {
        const blocker = group.find(i => pinned.has(i.id));
        return { ok: false, reason: `That would run into a fixed start. It is short by ${shift} min. Trim a session, shorten a break, or move the fixed start on purpose.`, shortfallMin: shift, blockedBy: blocker?.id };
      }
      break;
    }
    if (hasPin) {
      const gap = Math.max(0, start - prevEnd);
      const take = Math.min(shift, gap);
      shift -= take; gapAbsorbed += take;
    }
    let cut = 0;
    for (const item of group) {
      const s = toMin(item.start);
      const e = toMin(item.end);
      let endShift = shift;
      const mayCut = hasPin || (opts.absorbIntoBreaks && item.type === "break");
      if (mayCut && shift > 0) {
        const take = Math.min(shift, roomOf(item));
        if (take > 0) {
          cut = Math.max(cut, take);
          endShift = shift - take;
          cuts.push({ id: item.id, minutes: take, kind: item.type === "break" ? "break" : "session" });
        }
      }
      next.set(item.id, { start: s + shift, end: e + endShift });
    }
    shift -= cut;
    recovered += cut;
    prevEnd = Math.max(...group.map(i => toMin(i.end)));
  }

  if (hasPin && shift > 0) {
    return { ok: false, reason: `That would run into a fixed start. It is short by ${shift} min.`, shortfallMin: shift };
  }

  for (const [, t] of next) {
    if (t.start < 0) return { ok: false, reason: "That would move something before midnight. Nothing was changed." };
    if (t.end > endOfDay) {
      return { ok: false, reason: `That would end the day after ${fromMin(endOfDay)}. Nothing was changed.`, shortfallMin: t.end - endOfDay };
    }
  }

  const movedIds: string[] = [];
  const out = items.map(i => {
    const t = next.get(i.id);
    if (!t) return i;
    const start = fromMin(t.start);
    const end = fromMin(t.end);
    if (start === i.start && end === i.end) return i;
    movedIds.push(i.id);
    return { ...i, start, end, status: i.status === "complete" ? i.status : ("delayed" as const) };
  });
  return { ok: true, items: out, movedIds, recoveredMin: recovered, cuts, gapAbsorbedMin: gapAbsorbed };
}
