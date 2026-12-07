import { useRef, useState } from "react";
import { toast } from "sonner";
import { RunningLateDialog } from "@/components/document/running-late-dialog";
import type { OpsModel, ProgrammeItem } from "@/lib/event-model";
import { clearActuals, finishItem, isItemToday, lateBy, nowHHMM, startItem } from "@/lib/live-log";
import type { ShiftMode } from "@/lib/shift-times";

/** Shared live actions (Start now / Done / Undo / Running late) for run-of-show and Live pages. */
export function useLiveActions({ ops, setOps, eventDate, hardStops = {} }: {
  ops: OpsModel;
  setOps?: (m: OpsModel) => void;
  eventDate: string;
  hardStops?: Record<number, string>;
}) {
  const [lateRequest, setLateRequest] = useState<{ itemId: string; initialMinutes?: number; initialMode?: ShiftMode } | null>(null);
  const latestOps = useRef(ops);
  latestOps.current = ops;

  const openRunningLate = (itemId: string, initialMinutes?: number, initialMode?: ShiftMode) => {
    setLateRequest({
      itemId,
      ...(initialMinutes !== undefined ? { initialMinutes } : {}),
      ...(initialMode !== undefined ? { initialMode } : {}),
    });
  };

  const logActualTime = (i: ProgrammeItem) => {
    if (!setOps) return;
    const current = latestOps.current;
    const starting = i.status !== "in_progress";
    const nowDate = new Date();
    const now = nowHHMM(nowDate);
    const previousItems = current.items;
    const items = starting ? startItem(current.items, i.id, now) : finishItem(current.items, i.id, now);
    setOps({ ...current, items });

    if (!isItemToday(eventDate, i.day, nowDate)) return;
    const minutes = lateBy(i, starting ? "start" : "end", now);
    if (starting ? minutes < 3 : Math.abs(minutes) < 3) return;
    const message = starting
      ? `Started ${minutes} min late. Move the rest of the day?`
      : minutes >= 0
        ? `Ran ${minutes} min over. Move the rest of the day?`
        : `Finished ${Math.abs(minutes)} min early. Move the rest of the day?`;
    toast(message, {
      duration: 10000,
      action: {
        label: "Move rest of day",
        onClick: () => openRunningLate(i.id, minutes, starting ? "started-late" : "ran-over"),
      },
      cancel: {
        label: "Undo",
        onClick: () => setOps({ ...latestOps.current, items: previousItems }),
      },
    });
  };

  const undoActuals = (i: ProgrammeItem) => {
    if (!setOps) return;
    setOps({ ...latestOps.current, items: clearActuals(latestOps.current.items, i.id) });
  };

  const dialog = setOps && lateRequest ? <RunningLateDialog
    key={`${lateRequest.itemId}-${lateRequest.initialMinutes ?? "default"}-${lateRequest.initialMode ?? "default"}`}
    items={ops.items}
    itemId={lateRequest.itemId}
    hardStop={hardStops[ops.items.find(i => i.id === lateRequest.itemId)?.day ?? 1] ?? ""}
    initialMinutes={lateRequest.initialMinutes}
    initialMode={lateRequest.initialMode}
    onClose={() => setLateRequest(null)}
    onApply={result => {
      const previousItems = ops.items;
      const wasInProgress = previousItems.find(i => i.id === lateRequest.itemId)?.status === "in_progress";
      const items = wasInProgress
        ? result.items.map(item => item.id === lateRequest.itemId ? { ...item, status: "in_progress" as const } : item)
        : result.items;
      setOps({ ...ops, items });
      setLateRequest(null);
      toast(`Moved ${result.movedIds.length} items.`, {
        duration: 10000,
        action: { label: "Undo", onClick: () => setOps({ ...latestOps.current, items: previousItems }) },
      });
    }}
  /> : null;

  return { logActualTime, openRunningLate, undoActuals, dialog };
}
