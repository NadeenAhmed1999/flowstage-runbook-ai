import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { eventFromSaved, type EventMeta } from "@/lib/event-persist";
import type { OpsModel } from "@/lib/event-model";
import { talentSummary } from "@/lib/talent-summary";
import type { PortalStore, SubmissionRow } from "@/lib/speaker-portal";

const COLUMNS = "id, event_id, person_id, token, deadline, bio, session_title, session_abstract, travel_details, dietary_needs, headshot_path, slides_path, slides_name";

/** Lovable Cloud store for the speaker page. Runs with server privileges, so callers must go through resolveByToken first. */
export const cloudPortalStore: PortalStore = {
  async findByToken(token) {
    const { data, error } = await supabaseAdmin.from("speaker_submissions").select(COLUMNS).eq("token", token).maybeSingle();
    if (error) throw new Error("Could not load this page.");
    return (data as SubmissionRow | null) ?? null;
  },
  async speakerOf(eventId, personId) {
    const { data, error } = await supabaseAdmin.from("events").select("title, event_meta, ops").eq("id", eventId).maybeSingle();
    if (error) throw new Error("Could not load this page.");
    if (!data) return null;
    try {
      const event = eventFromSaved(data.event_meta as unknown as EventMeta, data.ops as unknown as OpsModel);
      const person = talentSummary(event).people.find(p => p.id === personId && p.duties.includes("Speaker"));
      return person ? { eventName: event.name || data.title, speakerName: person.name } : null;
    } catch {
      return null;
    }
  },
  async update(id, patch) {
    const { error } = await supabaseAdmin.from("speaker_submissions").update(patch).eq("id", id);
    if (error) throw new Error("Could not save. Please try again.");
  },
};

export async function signedFileUrl(bucket: string, path: string | null, seconds = 600): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabaseAdmin.storage.from(bucket).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}

export async function createUploadTicket(bucket: string, path: string): Promise<string> {
  const { data, error } = await supabaseAdmin.storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) throw new Error("Could not start the upload. Please try again.");
  return data.token;
}

/** Size in bytes of an uploaded file, or null when it is not there. */
export async function uploadedFileSize(bucket: string, path: string): Promise<number | null> {
  const slash = path.lastIndexOf("/");
  const { data } = await supabaseAdmin.storage.from(bucket).list(path.slice(0, slash), { search: path.slice(slash + 1) });
  const found = data?.find(file => file.name === path.slice(slash + 1));
  if (!found) return null;
  const size = (found.metadata as { size?: number } | null)?.size;
  return typeof size === "number" ? size : 0;
}

export async function removeFile(bucket: string, path: string | null): Promise<void> {
  if (path) await supabaseAdmin.storage.from(bucket).remove([path]);
}
