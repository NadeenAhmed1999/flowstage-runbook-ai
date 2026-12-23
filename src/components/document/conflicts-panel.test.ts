import { describe, expect, it } from "vitest";
import { sampleOps } from "@/lib/sample-summit-event";
import { detectConflicts } from "@/lib/conflicts";
import { restoreConflict, splitConflicts } from "@/components/document/conflicts-panel";
import { DRAFT_BANNER } from "@/components/app-shell/draft-guard";

describe("automatic checks: dismiss and restore", () => {
  const all = detectConflicts({ ...sampleOps, dismissedConflicts: [] });
  const first = all[0];
  if (!first) throw new Error("The sample event should raise at least one check");

  it("lists a dismissed check under Dismissed, not under open", () => {
    const ops = { ...sampleOps, dismissedConflicts: [first.id] };
    const { open, dismissed } = splitConflicts(ops);
    expect(dismissed.map((c) => c.id)).toEqual([first.id]);
    expect(open.some((c) => c.id === first.id)).toBe(false);
    expect(open.length).toBe(all.length - 1);
  });

  it("restores a dismissed check without touching other dismissals", () => {
    const ops = { ...sampleOps, dismissedConflicts: [first.id, "other"] };
    const back = restoreConflict(ops, first.id);
    expect(back.dismissedConflicts).toEqual(["other"]);
    expect(splitConflicts(back).open.some((c) => c.id === first.id)).toBe(true);
    expect(ops.dismissedConflicts).toEqual([first.id, "other"]);
  });
});

describe("restored-edits banner wording", () => {
  it("says Start over for a never-saved event and Undo my edits for a saved one", () => {
    expect(DRAFT_BANNER.secondary(null)).toBe("Start over");
    expect(DRAFT_BANNER.secondary("abc")).toBe("Undo my edits");
    expect(DRAFT_BANNER.message).toBe("Your latest edits were restored. They are only on this device and not saved to your account yet.");
    expect(DRAFT_BANNER.confirm).toBe("Remove these edits and go back to the last saved version?");
  });
});
