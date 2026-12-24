import { supabase } from "@/integrations/supabase/client";
import type { SpeakerSubmissionFields } from "@/lib/speaker-page";

/**
 * Organiser-side reads and writes for speaker links, with the user's own
 * session: row-level security only returns submissions for events the user
 * owns or edits.
 */
export type SpeakerLink = SpeakerSubmissionFields & {
  id: string; personId: string; token: string; deadline: string | null; slidesName: string | null; updatedAt: string;
};

const COLUMNS = "id, person_id, token, deadline, bio, session_title, session_abstract, travel_details, dietary_needs, headshot_path, slides_path, slides_name, updated_at";

export async function listSpeakerLinks(eventId: string): Promise<SpeakerLink[]> {
  const { data, error } = await supabase.from("speaker_submissions").select(COLUMNS).eq("event_id", eventId);
  if (error) throw error;
  return (data ?? []).map(r => ({
    id: r.id, personId: r.person_id, token: r.token, deadline: r.deadline, slidesName: r.slides_name, updatedAt: r.updated_at,
    bio: r.bio, sessionTitle: r.session_title, sessionAbstract: r.session_abstract, travelDetails: r.travel_details, dietaryNeeds: r.dietary_needs,
    hasHeadshot: !!r.headshot_path, hasSlides: !!r.slides_path,
  }));
}

/** Creates links for speakers that have none yet; existing links are left alone. */
export async function createSpeakerLinks(eventId: string, personIds: string[], deadline: string | null): Promise<void> {
  if (personIds.length === 0) return;
  const { error } = await supabase.from("speaker_submissions")
    .upsert(personIds.map(person_id => ({ event_id: eventId, person_id, deadline })), { onConflict: "event_id,person_id", ignoreDuplicates: true });
  if (error) throw error;
}

/** Replaces the link with a new random one made by the database; the old link stops working. */
export async function regenerateSpeakerLink(submissionId: string): Promise<void> {
  const { error } = await supabase.rpc("regenerate_speaker_link", { _submission_id: submissionId });
  if (error) throw error;
}

export async function setSpeakerDeadline(submissionId: string, deadline: string | null): Promise<void> {
  const { data, error } = await supabase.from("speaker_submissions").update({ deadline }).eq("id", submissionId).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Could not change the deadline.");
}

export async function setAllSpeakerDeadlines(eventId: string, deadline: string | null): Promise<void> {
  const { error } = await supabase.from("speaker_submissions").update({ deadline }).eq("event_id", eventId);
  if (error) throw error;
}
