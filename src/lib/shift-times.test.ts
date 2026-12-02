import { describe, expect, it } from "vitest";
import type { ProgrammeItem } from "./event-model";
import { shiftFollowing } from "./shift-times";

const mk = (id: string, day: number, start: string, end: string, type: string = "session", status: ProgrammeItem["status"] = "planned") =>
  ({ id, day, start, end, type, status, title: id } as unknown as ProgrammeItem);

const DAY = [
  mk("open", 1, "09:00", "09:30"),
  mk("p1", 1, "09:30", "10:45"),
  mk("brk", 1, "10:45", "11:15", "break"),
  mk("a", 1, "11:15", "12:15"),
  mk("b", 1, "11:15", "12:15"),
  mk("lunch", 1, "12:15", "13:15", "break"),
  mk("c", 1, "13:15", "14:15"),
  mk("d2", 2, "09:00", "10:00"),
];
const get = (r: ReturnType<typeof shiftFollowing>, id: string) => {
  if (!r.ok) throw new Error(r.reason);
  const i = r.items.find(x => x.id === id);
  if (!i) throw new Error(`missing ${id}`);
  return `${i.start}-${i.end}`;
};

describe("shiftFollowing", () => {
  it("ran over: extends the item and moves everything after it, same day only", () => {
    const r = shiftFollowing(DAY, { itemId: "p1", minutes: 15, mode: "ran-over" });
    expect(get(r, "open")).toBe("09:00-09:30");
    expect(get(r, "p1")).toBe("09:30-11:00");
    expect(get(r, "brk")).toBe("11:00-11:30");
    expect(get(r, "a")).toBe("11:30-12:30");
    expect(get(r, "b")).toBe("11:30-12:30");
    expect(get(r, "c")).toBe("13:30-14:30");
    expect(get(r, "d2")).toBe("09:00-10:00");
    if (r.ok) expect(r.movedIds).toHaveLength(6);
  });
  it("started late: moves the item itself too", () => {
    const r = shiftFollowing(DAY, { itemId: "a", minutes: 10, mode: "started-late" });
    expect(get(r, "a")).toBe("11:25-12:25");
    expect(get(r, "b")).toBe("11:25-12:25");
    expect(get(r, "p1")).toBe("09:30-10:45");
    expect(get(r, "lunch")).toBe("12:25-13:25");
  });
  it("a parallel session is not pushed when the other one runs over", () => {
    const r = shiftFollowing(DAY, { itemId: "a", minutes: 20, mode: "ran-over" });
    expect(get(r, "a")).toBe("11:15-12:35");
    expect(get(r, "b")).toBe("11:15-12:15");
    expect(get(r, "lunch")).toBe("12:35-13:35");
  });
  it("can win time back by shortening later breaks, never below the minimum", () => {
    const r = shiftFollowing(DAY, { itemId: "p1", minutes: 20, mode: "ran-over", absorbIntoBreaks: true, minBreakMin: 10 });
    expect(get(r, "brk")).toBe("11:05-11:15");
    expect(get(r, "a")).toBe("11:15-12:15");
    expect(get(r, "lunch")).toBe("12:15-13:15");
    if (r.ok) expect(r.recoveredMin).toBe(20);
    const big = shiftFollowing(DAY, { itemId: "p1", minutes: 50, mode: "ran-over", absorbIntoBreaks: true });
    expect(get(big, "brk")).toBe("11:35-11:45");
    expect(get(big, "a")).toBe("11:45-12:45");
    // lunch absorbs the rest (30 of its 60 min), so the afternoon is back on time
    expect(get(big, "lunch")).toBe("12:45-13:15");
    expect(get(big, "c")).toBe("13:15-14:15");
  });
  it("marks moved items delayed but keeps completed ones as they are", () => {
    const items = DAY.map(i => (i.id === "brk" ? { ...i, status: "complete" as const } : i));
    const r = shiftFollowing(items, { itemId: "p1", minutes: 5, mode: "ran-over" });
    if (!r.ok) throw new Error(r.reason);
    expect(r.items.find(i => i.id === "a")?.status).toBe("delayed");
    expect(r.items.find(i => i.id === "brk")?.status).toBe("complete");
    expect(r.items.find(i => i.id === "open")?.status).toBe("planned");
  });
  it("supports finishing early with a negative shift", () => {
    const r = shiftFollowing(DAY, { itemId: "p1", minutes: -10, mode: "ran-over" });
    expect(get(r, "p1")).toBe("09:30-10:35");
    expect(get(r, "a")).toBe("11:05-12:05");
  });
  it("refuses bad input and midnight overflow without changing anything", () => {
    expect(shiftFollowing(DAY, { itemId: "nope", minutes: 5, mode: "ran-over" }).ok).toBe(false);
    expect(shiftFollowing(DAY, { itemId: "p1", minutes: 0, mode: "ran-over" }).ok).toBe(false);
    const late = [mk("x", 1, "22:00", "23:00"), mk("y", 1, "23:00", "23:50")];
    const r = shiftFollowing(late, { itemId: "x", minutes: 30, mode: "ran-over" });
    expect(r.ok).toBe(false);
  });

  describe("fixed starts", () => {
    const D = [
      mk("p1", 1, "09:30", "10:45"),
      mk("brk", 1, "10:45", "11:15", "break"),
      mk("a", 1, "11:15", "12:15"),
      mk("lunch", 1, "12:15", "13:15", "break"),
      mk("keynote", 1, "13:15", "14:15"),
      mk("close", 1, "14:15", "15:00"),
    ];
    it("keeps the pinned item in place and absorbs the delay before it", () => {
      const r = shiftFollowing(D, { itemId: "p1", minutes: 20, mode: "ran-over", pinnedIds: ["keynote"] });
      expect(get(r, "p1")).toBe("09:30-11:05");
      expect(get(r, "brk")).toBe("11:05-11:15");
      expect(get(r, "a")).toBe("11:15-12:15");
      expect(get(r, "lunch")).toBe("12:15-13:15");
      expect(get(r, "keynote")).toBe("13:15-14:15");
      expect(get(r, "close")).toBe("14:15-15:00");
      if (r.ok) expect(r.cuts).toEqual([{ id: "brk", minutes: 20, kind: "break" }]);
    });
    it("uses later breaks when the first one is too short, still never below the minimum", () => {
      const r = shiftFollowing(D, { itemId: "p1", minutes: 45, mode: "ran-over", pinnedIds: ["keynote"] });
      expect(get(r, "brk")).toBe("11:30-11:40");
      expect(get(r, "lunch")).toBe("12:40-13:15");
      expect(get(r, "keynote")).toBe("13:15-14:15");
    });
    it("fails with the exact shortfall instead of moving a pinned item", () => {
      const r = shiftFollowing(D, { itemId: "p1", minutes: 80, mode: "ran-over", pinnedIds: ["keynote"] });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.shortfallMin).toBe(10);
        expect(r.blockedBy).toBe("keynote");
      }
    });
    it("can trim sessions only when allowed", () => {
      const noTrim = shiftFollowing(D, { itemId: "p1", minutes: 80, mode: "ran-over", pinnedIds: ["keynote"] });
      const trim = shiftFollowing(D, { itemId: "p1", minutes: 80, mode: "ran-over", pinnedIds: ["keynote"], allowTrimSessions: true });
      expect(noTrim.ok).toBe(false);
      expect(trim.ok).toBe(true);
      expect(get(trim, "keynote")).toBe("13:15-14:15");
      if (trim.ok) expect(trim.cuts.some(c => c.kind === "session")).toBe(true);
    });
    it("a free gap before the pinned item absorbs delay without cutting anything", () => {
      const withGap = [mk("x", 1, "09:00", "10:00"), mk("fixed", 1, "10:30", "11:00")];
      const r = shiftFollowing(withGap, { itemId: "x", minutes: 20, mode: "ran-over", pinnedIds: ["fixed"] });
      expect(get(r, "x")).toBe("09:00-10:20");
      expect(get(r, "fixed")).toBe("10:30-11:00");
      if (r.ok) expect(r.gapAbsorbedMin).toBe(20);
    });
    it("leaves everything after the pin unchanged and can be overridden on purpose", () => {
      const r = shiftFollowing(D, { itemId: "p1", minutes: 20, mode: "ran-over", pinnedIds: ["keynote"] });
      expect(get(r, "close")).toBe("14:15-15:00");
      const o = shiftFollowing(D, { itemId: "p1", minutes: 20, mode: "ran-over", pinnedIds: ["keynote"], ignorePins: true });
      expect(get(o, "keynote")).toBe("13:35-14:35");
    });
    it("respects a hard stop for the end of the day", () => {
      const r = shiftFollowing(D, { itemId: "p1", minutes: 20, mode: "ran-over", hardStop: "15:10" });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.shortfallMin).toBe(10);
      expect(shiftFollowing(D, { itemId: "p1", minutes: 10, mode: "ran-over", hardStop: "15:10" }).ok).toBe(true);
    });
  });
});
