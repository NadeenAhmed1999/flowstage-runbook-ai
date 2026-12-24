import { supabase } from "@/integrations/supabase/client";
import type { OpsModel } from "@/lib/event-model";
import { eventRowOf, type EventMeta } from "@/lib/event-persist";
import type { StoredAiResults } from "@/lib/ai-results";
import type { Json } from "@/integrations/supabase/types";
import { duplicateEventInput } from "@/lib/event-list-summary";

/**
 * Browser-side persistence for saved events. All reads and writes go through
 * the Supabase client with the user's own session, so Row Level Security on
 * the `events` table decides what is visible — owners see their events,
 * collaborators see shared ones, nobody else does.
 */

export type SavedEventSummary = {
  id: string;
  title: string;
  ownerId: string;
  updatedAt: string;
  eventMeta: EventMeta;
  ops: OpsModel;
};

export type SavedEventInput = {
  id?: string;
  title: string;
  eventMeta: EventMeta;
  ops: OpsModel;
  /** Undefined keeps the stored AI results as they are; null clears them. */
  aiResults?: StoredAiResults | null | undefined;
};

export type LoadedEvent = {
  id: string;
  title: string;
  updatedAt: string;
  eventMeta: EventMeta;
  ops: OpsModel;
  /** Raw stored AI results; null on older rows. */
  aiResults: unknown;
};

export async function listSavedEvents(): Promise<SavedEventSummary[]> {
  const { data, error } = await supabase
    .from("events")
    .select("id, title, owner_id, updated_at, event_meta, ops")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id, title: r.title, ownerId: r.owner_id, updatedAt: r.updated_at, eventMeta: r.event_meta as EventMeta, ops: r.ops as OpsModel }));
}

export async function duplicateSavedEvent(id: string): Promise<string> {
  const source = await loadSavedEvent(id);
  const copy = duplicateEventInput(source);
  const { data, error } = await supabase.from("events").insert({
    id: copy.id, title: copy.title, event_meta: copy.eventMeta, ops: copy.ops, ai_results: (copy.aiResults ?? null) as unknown as Json,
  }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function saveEventRow(input: SavedEventInput): Promise<string> {
  const row = eventRowOf(input) as unknown as { title: string; event_meta: NonNullable<Json>; ops: NonNullable<Json>; ai_results?: Json | null };
  if (input.id) {
    const { data, error } = await supabase.from("events").update(row).eq("id", input.id).select("id");
    if (error) throw error;
    assertRowsUpdated(data);
    return input.id;
  }
  const { data, error } = await supabase.from("events").insert(row).select("id").single();
  if (error) throw error;
  return data.id;
}

export const SAVE_FAILED_MESSAGE = "Couldn't save. Your changes are still on this device.";

/** An update that matched zero rows (deleted, or no access) is a failed save. */
export function assertRowsUpdated(data: unknown[] | null | undefined): void {
  if (!data || data.length === 0) throw new Error(SAVE_FAILED_MESSAGE);
}

export async function loadSavedEvent(id: string): Promise<LoadedEvent> {
  const { data, error } = await supabase
    .from("events")
    .select("id, title, event_meta, ops, updated_at, ai_results")
    .eq("id", id)
    .single();
  if (error) throw error;
  return {
    id: data.id,
    title: data.title,
    updatedAt: data.updated_at,
    eventMeta: data.event_meta as EventMeta,
    ops: data.ops as OpsModel,
    aiResults: data.ai_results ?? null,
  };
}

/** Only the stored AI results of a saved event (used after a reload, when the schedule comes from the device). */
export async function loadSavedAiResults(id: string): Promise<unknown> {
  const { data, error } = await supabase.from("events").select("ai_results").eq("id", id).single();
  if (error) throw error;
  return data.ai_results ?? null;
}

export async function deleteSavedEvent(id: string): Promise<void> {
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) throw error;
}

export async function getSignedInUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}
