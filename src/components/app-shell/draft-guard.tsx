import { useEffect, useRef, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { X } from "lucide-react";
import { toast } from "sonner";
import { useEvent } from "@/components/event-context";
import { useAuthState, useCurrentPath } from "@/components/app-shell/account-menu";
import { getSavedState, resetSavedEvent, restoreSavedLink, useSavedEvent } from "@/hooks/use-saved-event";
import { DRAFT_KEY, parseDraft, serializeDraft, snapshotOf } from "@/lib/event-draft";
import { hasUnsavedEdits, isBlankEvent } from "@/lib/new-event";
import { SAVE_FAILED_MESSAGE } from "@/lib/event-store";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/** Wording of the restored-edits banner; the secondary action depends on whether the event was ever saved. */
export const DRAFT_BANNER = {
  message: "Your latest edits were restored. They are only on this device and not saved to your account yet.",
  confirm: "Remove these edits and go back to the last saved version?",
  secondary: (savedId: string | null) => (savedId ? "Undo my edits" : "Start over"),
};

/**
 * Keeps the in-progress event on this device: restores it after mount (SSR-safe),
 * autosaves ~500 ms after changes, and warns before leaving with unsaved changes.
 */
export function DraftGuard() {
  const { event, reset, setEvent, replaceAi } = useEvent();
  const { savedId, savedSnapshot, save, load, status, epoch, syncAi } = useSavedEvent();
  const { userId } = useAuthState();
  const nextPath = useCurrentPath();
  const navigate = useNavigate();
  // The setup page has its own bottom action bar, so on phones the banner sits at the top there.
  const onSetupPage = useRouterState({ select: (s) => s.location.pathname === "/app/new" });
  const [restored, setRestored] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const ready = useRef(false);
  const dirty = useRef(false);

  useEffect(() => {
    try {
      const d = parseDraft(localStorage.getItem(DRAFT_KEY));
      if (d) {
        setEvent(d.event);
        restoreSavedLink(d.savedId, d.saved ? snapshotOf(d.event) : null);
        // A blank new event that was never typed into is kept, but it is not "restored edits".
        setRestored(!d.saved && !isBlankEvent(d.event));
      }
    } catch { /* storage unavailable */ }
    ready.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // AI results are never on the device: fetch them for a reloaded saved event, and drop them when the event is replaced.
  useEffect(() => {
    if (userId && savedId) void syncAi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, savedId]);
  useEffect(() => {
    if (epoch > 0) replaceAi(null);
    // A "New event" action replaced the event: the restored-edits banner no longer applies.
    if (epoch > 0 && isBlankEvent(event)) setRestored(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epoch]);

  useEffect(() => {
    dirty.current = hasUnsavedEdits(event, { savedId, savedSnapshot });
    if (!ready.current) return;
    const t = setTimeout(() => {
      try {
        // A saved event stays on the device too, so a reload reopens it instead of the sample.
        const linked = getSavedState().savedId;
        // A blank new event stays too, so a reload keeps the empty form instead of the sample.
        if (dirty.current || linked || isBlankEvent(event)) localStorage.setItem(DRAFT_KEY, serializeDraft(event, linked, !dirty.current));
        else localStorage.removeItem(DRAFT_KEY);
      } catch { /* quota or private mode */ }
    }, 500);
    return () => clearTimeout(t);
  }, [event, savedId, savedSnapshot]);

  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!dirty.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, []);

  if (!restored) return null;

  async function onSave() {
    if (!userId) {
      void navigate({ to: "/auth", search: { next: nextPath } });
      return;
    }
    try {
      await save();
      toast.success("Event saved");
      setRestored(false);
    } catch {
      toast.error(SAVE_FAILED_MESSAGE);
    }
  }

  async function onRemoveEdits() {
    setConfirming(false);
    if (savedId) {
      try {
        await load(savedId);
      } catch {
        toast.error("Couldn't load the last saved version. Your edits are still on this device.");
        return;
      }
    } else {
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      dirty.current = false;
      reset();
      resetSavedEvent();
    }
    setRestored(false);
  }

  return (
    <>
      <div role="status" className={`fixed inset-x-3 ${onSetupPage ? "top-3 md:top-auto" : "bottom-[calc(4.5rem+env(safe-area-inset-bottom))]"} z-50 mx-auto max-w-md rounded-md border border-border bg-background p-3 text-xs text-navy shadow-md md:bottom-4`}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <p className="min-w-0 leading-relaxed">{DRAFT_BANNER.message}</p>
          <Button type="button" variant="ghost" size="icon" className="-mr-1 -mt-1 h-11 w-11 shrink-0" aria-label="Dismiss" onClick={() => setRestored(false)}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" className="min-h-11 text-xs" disabled={status === "saving"} onClick={() => void onSave()}>
            {status === "saving" ? "Saving…" : "Save"}
          </Button>
          <Button type="button" variant="outline" className="min-h-11 text-xs" onClick={() => setConfirming(true)}>
            {DRAFT_BANNER.secondary(savedId)}
          </Button>
        </div>
      </div>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base">{DRAFT_BANNER.confirm}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="min-h-11">Keep my edits</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" onClick={() => void onRemoveEdits()}>{DRAFT_BANNER.secondary(savedId)}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
