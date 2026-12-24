import { useCallback, useSyncExternalStore } from "react";
import { useEvent } from "@/components/event-context";
import { pickEventMeta, eventFromSaved } from "@/lib/event-persist";
import { saveEventRow, loadSavedEvent, loadSavedAiResults } from "@/lib/event-store";
import { fromStoredAiResults, mergeLoadedAi, toStoredAiResults } from "@/lib/ai-results";
import { snapshotOf } from "@/lib/event-draft";

/**
 * Tracks which saved event (if any) the in-memory event is linked to, plus the
 * save status. Kept in a tiny module-level store so every component (top bar,
 * menus, sign-out) shares one value without touching event-context.
 */
export type SaveStatus = "idle" | "saving" | "saved" | "error";

/** aiSynced: the account's AI results are in memory (false right after a reload, until fetched). epoch: counts resets. */
type State = { savedId: string | null; status: SaveStatus; error: string | null; savedSnapshot: string | null; aiSynced: boolean; epoch: number };

let state: State = { savedId: null, status: "idle", error: null, savedSnapshot: null, aiSynced: true, epoch: 0 };
const listeners = new Set<() => void>();

function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const SERVER_STATE: State = { savedId: null, status: "idle", error: null, savedSnapshot: null, aiSynced: true, epoch: 0 };

/** Clear the saved link (new event, sign-out). Usable outside React. */
export function resetSavedEvent() {
  setState({ savedId: null, status: "idle", error: null, savedSnapshot: null, aiSynced: true, epoch: state.epoch + 1 });
}

/** Restore the saved link from a device draft. Without a snapshot it counts as unsaved. */
export function restoreSavedLink(savedId: string | null, savedSnapshot: string | null = null) {
  setState({ savedId, status: savedSnapshot ? "saved" : "idle", error: null, savedSnapshot, aiSynced: !savedId });
}

export function getSavedState() {
  return state;
}

export function useSavedEvent() {
  const snap = useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
  const { event, ops, setEvent, ai, scheduleHash, replaceAi, mergeAi } = useEvent();

  const save = useCallback(async () => {
    setState({ status: "saving", error: null });
    try {
      // After a reload the account's AI results may not be in memory yet: fetch them first so Save never wipes them.
      let current = ai;
      let synced = state.aiSynced || !state.savedId;
      if (!synced && state.savedId) {
        try {
          const loaded = fromStoredAiResults(await loadSavedAiResults(state.savedId));
          current = mergeLoadedAi(ai, loaded);
          mergeAi(loaded);
          synced = true;
        } catch { /* keep the stored AI results untouched */ }
      }
      const id = await saveEventRow({
        id: state.savedId ?? undefined,
        title: event.name || "Untitled event",
        eventMeta: pickEventMeta(event),
        ops,
        aiResults: synced ? toStoredAiResults(current, scheduleHash, new Date().toISOString()) : undefined,
      });
      setState({ savedId: id, status: "saved", savedSnapshot: snapshotOf(event), aiSynced: synced });
      return id;
    } catch (err) {
      setState({ status: "error", error: err instanceof Error ? err.message : "Save failed" });
      throw err;
    }
  }, [event, ops, ai, scheduleHash, mergeAi]);

  const load = useCallback(
    async (id: string) => {
      const row = await loadSavedEvent(id);
      const next = eventFromSaved(row.eventMeta, row.ops);
      setEvent(next);
      replaceAi(fromStoredAiResults(row.aiResults));
      setState({ savedId: row.id, status: "saved", error: null, savedSnapshot: snapshotOf(next), aiSynced: true });
    },
    [setEvent, replaceAi],
  );

  /** After a reload: bring the saved event's AI results back from the account (they are never kept on the device). */
  const syncAi = useCallback(async () => {
    const id = state.savedId;
    if (!id || state.aiSynced) return;
    try {
      const loaded = fromStoredAiResults(await loadSavedAiResults(id));
      if (state.savedId !== id || state.aiSynced) return;
      mergeAi(loaded);
      setState({ aiSynced: true });
    } catch { /* signed out or offline: stays unsynced, Save retries */ }
  }, [mergeAi]);

  return { epoch: snap.epoch, syncAi, savedSnapshot: snap.savedSnapshot, savedId: snap.savedId, status: snap.status, error: snap.error, save, load, reset: resetSavedEvent };
}
