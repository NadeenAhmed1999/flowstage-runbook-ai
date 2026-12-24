import { isDeadlinePassed, isTokenShape, type SpeakerFileKind } from "@/lib/speaker-page";

/**
 * Token-gated access to ONE speaker submission. Every public read and write
 * goes through `resolveByToken`, so a link can only ever reach the submission
 * its token points to. The store is injected so the rules are unit-tested
 * without a database; the server wires it to Lovable Cloud.
 */
export type SubmissionRow = {
  id: string;
  event_id: string;
  person_id: string;
  token: string;
  deadline: string | null;
  bio: string;
  session_title: string;
  session_abstract: string;
  travel_details: string;
  dietary_needs: string;
  headshot_path: string | null;
  slides_path: string | null;
  slides_name: string | null;
};

export type SpeakerTextInput = { bio: string; sessionTitle: string; sessionAbstract: string; travelDetails: string; dietaryNeeds: string };

export interface PortalStore {
  findByToken(token: string): Promise<SubmissionRow | null>;
  /** The event name and the speaker's current name, or null when that person is no longer a speaker in the saved event. */
  speakerOf(eventId: string, personId: string): Promise<{ eventName: string; speakerName: string } | null>;
  update(id: string, patch: Partial<Omit<SubmissionRow, "id" | "event_id" | "person_id" | "token">>): Promise<void>;
}

export type Resolved = { row: SubmissionRow; eventName: string; speakerName: string; closed: boolean };

export async function resolveByToken(store: PortalStore, token: unknown, now: Date): Promise<Resolved | null> {
  if (!isTokenShape(token)) return null;
  const row = await store.findByToken(token);
  if (!row || row.token !== token) return null;
  const speaker = await store.speakerOf(row.event_id, row.person_id);
  if (!speaker) return null;
  return { row, ...speaker, closed: isDeadlinePassed(row.deadline, now) };
}

/** What the speaker page may see: only this speaker's own submission plus the event name. Never ids, tokens or paths. */
export type SpeakerPageView = {
  eventName: string;
  speakerName: string;
  deadline: string | null;
  closed: boolean;
  bio: string;
  sessionTitle: string;
  sessionAbstract: string;
  travelDetails: string;
  dietaryNeeds: string;
  hasHeadshot: boolean;
  hasSlides: boolean;
  slidesName: string | null;
};

export function toPageView(r: Resolved): SpeakerPageView {
  return {
    eventName: r.eventName, speakerName: r.speakerName, deadline: r.row.deadline, closed: r.closed,
    bio: r.row.bio, sessionTitle: r.row.session_title, sessionAbstract: r.row.session_abstract,
    travelDetails: r.row.travel_details, dietaryNeeds: r.row.dietary_needs,
    hasHeadshot: !!r.row.headshot_path, hasSlides: !!r.row.slides_path, slidesName: r.row.slides_name,
  };
}

export type WriteResult = "saved" | "not_found" | "closed";

export async function saveSpeakerText(store: PortalStore, token: unknown, input: SpeakerTextInput, now: Date): Promise<WriteResult> {
  const resolved = await resolveByToken(store, token, now);
  if (!resolved) return "not_found";
  if (resolved.closed) return "closed";
  await store.update(resolved.row.id, {
    bio: input.bio.trim(), session_title: input.sessionTitle.trim(), session_abstract: input.sessionAbstract.trim(),
    travel_details: input.travelDetails.trim(), dietary_needs: input.dietaryNeeds.trim(),
  });
  return "saved";
}

/** Files live under <event id>/<submission id>/<kind>-<random>.<ext>; a path outside that folder is never accepted. */
export const filePrefix = (row: Pick<SubmissionRow, "id" | "event_id">, kind: SpeakerFileKind) => `${row.event_id}/${row.id}/${kind}-`;

export function ownsFilePath(row: Pick<SubmissionRow, "id" | "event_id">, kind: SpeakerFileKind, path: string): boolean {
  const prefix = filePrefix(row, kind);
  return path.startsWith(prefix) && /^[a-f0-9]{16,}\.[a-z0-9]{2,5}$/.test(path.slice(prefix.length));
}
