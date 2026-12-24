import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useEvent } from "@/components/event-context";
import { getSavedState } from "@/hooks/use-saved-event";
import { DRAFT_KEY } from "@/lib/event-draft";
import { beginNewEvent, hasUnsavedEdits, NEW_EVENT_CONFIRM } from "@/lib/new-event";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const listeners = new Set<() => void>();

/** onClick for every "New event" link: the guard below asks first when work would be lost, then starts a blank event. */
export function startNewEvent(e: MouseEvent) {
  e.preventDefault();
  listeners.forEach((l) => l());
}

/** Mounted once in the root layout. The one place a "New event" action replaces the current event. */
export function NewEventGuard() {
  const { event, setEvent, replaceAi } = useEvent();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);

  const start = () => {
    setAsking(false);
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* storage unavailable */ }
    // Same replacement as import and "Start over": new event data, then forget the saved link (which also clears AI results).
    setEvent(beginNewEvent());
    replaceAi(null);
    void navigate({ to: "/app/new", search: { new: true } });
  };
  const latest = useRef({ event, start });
  latest.current = { event, start };

  useEffect(() => {
    const onRequest = () => {
      if (hasUnsavedEdits(latest.current.event, getSavedState())) setAsking(true);
      else latest.current.start();
    };
    listeners.add(onRequest);
    return () => { listeners.delete(onRequest); };
  }, []);

  return (
    <AlertDialog open={asking} onOpenChange={setAsking}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-base">{NEW_EVENT_CONFIRM.title}</AlertDialogTitle>
          <AlertDialogDescription>{NEW_EVENT_CONFIRM.message(event.name)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel className="min-h-11">{NEW_EVENT_CONFIRM.cancel}</AlertDialogCancel>
          <AlertDialogAction className="min-h-11" onClick={start}>{NEW_EVENT_CONFIRM.confirm}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
