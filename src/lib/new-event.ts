import type { EventData } from "@/components/event-context";
import { resetSavedEvent } from "@/hooks/use-saved-event";
import { seedSnapshot, snapshotOf } from "@/lib/event-draft";

/** The empty event every "New event" action starts from. Nothing of the previous event is carried over. */
export function blankEvent(): EventData {
  return {
    name: "",
    type: "Conference",
    date: "",
    sessions: [],
    speakers: [],
    moderators: [],
    breaks: [],
    sponsors: [],
    components: [],
    avRequirements: "",
  };
}

let blankSnap: string | null = null;
export function blankSnapshot(): string {
  return (blankSnap ??= snapshotOf(blankEvent()));
}

export function isBlankEvent(e: EventData): boolean {
  return snapshotOf(e) === blankSnapshot();
}

/**
 * Is there work that only exists here? A saved event counts when it differs from its last
 * saved copy (or was restored on this device without one); an unsaved event counts unless
 * it is still the untouched sample or still blank.
 */
export function hasUnsavedEdits(e: EventData, saved: { savedId: string | null; savedSnapshot: string | null }): boolean {
  const snap = snapshotOf(e);
  if (saved.savedId) return snap !== saved.savedSnapshot;
  return snap !== seedSnapshot() && snap !== blankSnapshot();
}

/** The reset behind every "New event" action: forget the saved link (so the next Save creates a new saved event) and hand back a blank event. */
export function beginNewEvent(): EventData {
  resetSavedEvent();
  return blankEvent();
}

/** Wording of the confirmation shown before a "New event" action throws unsaved work away. */
export const NEW_EVENT_CONFIRM = {
  title: "Start a new event?",
  message: (name: string) => `“${name.trim() || "Untitled event"}” has edits that are not saved to your account. Starting a new event removes them from this device.`,
  cancel: "Cancel",
  confirm: "Start new event",
};
