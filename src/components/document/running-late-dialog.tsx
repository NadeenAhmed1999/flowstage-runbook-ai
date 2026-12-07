import { useState } from "react";
import { shiftFollowing, type ShiftOptions, type ShiftResult, type ShiftMode } from "@/lib/shift-times";
import { fromMin, toMin, type ProgrammeItem } from "@/lib/event-model";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

// Keep the supplied pure helper unchanged; reject unsafe edge cases at this UI boundary.
export function previewShift(items: ProgrammeItem[], options: ShiftOptions): ShiftResult {
  const result = shiftFollowing(items, options);
  if (!result.ok) return result;
  if (!options.ignorePins) {
    const pins = new Set(options.pinnedIds ?? []);
    const fixedSlots = new Set(items.filter(i => pins.has(i.id)).map(i => `${i.day}:${i.start}`));
    const movedPin = result.items.find(i => {
      const before = items.find(old => old.id === i.id);
      return before && fixedSlots.has(`${before.day}:${before.start}`) && before.start !== i.start;
    });
    if (movedPin) return { ok: false, reason: "That would move a fixed start. Move it on purpose or cancel.", blockedBy: movedPin.id };
  }
  if (result.items.some(i => result.movedIds.includes(i.id) && toMin(i.end) <= toMin(i.start))) {
    return { ok: false, reason: "That would leave an item with no duration. Nothing was changed." };
  }
  if (options.hardStop) {
    const day = items.find(i => i.id === options.itemId)?.day;
    const lastEnd = Math.max(0, ...result.items.filter(i => i.day === day).map(i => toMin(i.end)));
    const shortfallMin = lastEnd - toMin(options.hardStop);
    if (shortfallMin > 0) return { ok: false, reason: `That would end the day after ${options.hardStop}. Nothing was changed.`, shortfallMin };
  }
  return result;
}

export function RunningLateDialog({ items, itemId, hardStop, initialMinutes = 15, initialMode = "ran-over", onClose, onApply }: {
  items: ProgrammeItem[];
  itemId: string;
  hardStop: string;
  initialMinutes?: number;
  initialMode?: ShiftMode;
  onClose: () => void;
  onApply: (result: Extract<ShiftResult, { ok: true }>) => void;
}) {
  const [minutes, setMinutes] = useState(String(initialMinutes));
  const [mode, setMode] = useState<ShiftMode>(initialMode);
  const [absorb, setAbsorb] = useState(false);
  const [trim, setTrim] = useState(false);
  const [ignorePins, setIgnorePins] = useState(false);
  const [confirmOverride, setConfirmOverride] = useState(false);
  const target = items.find(i => i.id === itemId);
  const pinnedIds = items.filter(i => i.pinned).map(i => i.id);
  const hasFixedAhead = items.some(i => i.day === target?.day && i.id !== itemId && i.pinned && toMin(i.start) >= toMin(target?.[mode === "ran-over" ? "end" : "start"] ?? ""));
  const result = previewShift(items, {
    itemId, minutes: Number(minutes), mode, pinnedIds, ignorePins,
    absorbIntoBreaks: absorb, allowTrimSessions: trim,
    ...(hardStop ? { hardStop } : {}),
  });
  const dayEnd = (rows: ProgrammeItem[]) => fromMin(Math.max(0, ...rows.filter(i => i.day === target?.day).map(i => toMin(i.end))));
  const apply = () => {
    if (!result.ok) return;
    onApply(result);
  };

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-md p-4">
      <DialogHeader>
        <DialogTitle>{target?.title ?? "Item"} ran late?</DialogTitle>
        <DialogDescription className="pr-5">Moves everything after it on this day. Fixed starts stay put.</DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        <label className="block space-y-1 text-sm" htmlFor="shift-minutes"><span>Minutes</span>
          <Input id="shift-minutes" type="number" min={-480} max={480} step={1} value={minutes} onChange={e => setMinutes(e.target.value)} className="min-h-11" />
        </label>
        <div className="grid grid-cols-4 gap-2">
          {[5, 10, 15, 30].map(n => <Button key={n} variant={minutes === String(n) ? "default" : "outline"} className="min-h-11" onClick={() => setMinutes(String(n))}>+{n}</Button>)}
        </div>
        <div role="group" aria-label="Delay type" className="grid gap-2">
          <Button variant={mode === "ran-over" ? "default" : "outline"} className="min-h-11 whitespace-normal" aria-pressed={mode === "ran-over"} onClick={() => setMode("ran-over")}>Ran over (ends later)</Button>
          <Button variant={mode === "started-late" ? "default" : "outline"} className="min-h-11 whitespace-normal" aria-pressed={mode === "started-late"} onClick={() => setMode("started-late")}>Started late (whole item moves)</Button>
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <Checkbox checked={absorb} onCheckedChange={value => setAbsorb(value === true)} />
          <span>Shorten later breaks to catch up</span>
        </label>
        {(hasFixedAhead || (!result.ok && result.blockedBy)) && <label className="flex min-h-11 items-center gap-3 text-sm">
          <Checkbox checked={trim} onCheckedChange={value => setTrim(value === true)} />
          <span>Allow trimming sessions (up to 25%)</span>
        </label>}
        <div aria-live="polite" className="space-y-2 text-sm">
          {result.ok ? <>
            <p>{result.movedIds.length} items move. Day ends at {dayEnd(result.items)} (was {dayEnd(items)}).</p>
            {result.cuts.length > 0 && <ul className="space-y-1 text-muted-foreground">{result.cuts.map(cut => <li key={cut.id}>{items.find(i => i.id === cut.id)?.title ?? cut.id} shortened by {cut.minutes} min</li>)}</ul>}
            {ignorePins && <p className="text-destructive">Fixed starts will move.</p>}
          </> : <p role="alert" className="text-destructive">{result.reason}</p>}
        </div>
        {!result.ok && <div className="grid gap-2">
          {result.blockedBy && !trim && <Button variant="outline" className="min-h-11 whitespace-normal" onClick={() => setTrim(true)}>Allow trimming sessions</Button>}
          {result.blockedBy && !ignorePins && <Button variant="outline" className="min-h-11 whitespace-normal" onClick={() => setConfirmOverride(true)}>Shift the fixed start too</Button>}
        </div>}
        {confirmOverride && <div role="alert" className="space-y-2 border-t border-border pt-3 text-sm">
          <p>Move fixed starts too? This overrides their pins for this shift.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" className="min-h-11" onClick={() => { setIgnorePins(true); setConfirmOverride(false); }}>Confirm override</Button>
            <Button variant="outline" className="min-h-11" onClick={() => setConfirmOverride(false)}>Keep fixed starts</Button>
          </div>
        </div>}
        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button variant="outline" className="min-h-11" onClick={onClose}>Cancel</Button>
          <Button className="min-h-11" disabled={!result.ok || confirmOverride} onClick={apply}>Apply</Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}