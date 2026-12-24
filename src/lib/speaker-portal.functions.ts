import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkSpeakerFile, SPEAKER_FILE_RULES } from "@/lib/speaker-page";
import { filePrefix, ownsFilePath, resolveByToken, saveSpeakerText, toPageView, type SpeakerPageView, type WriteResult } from "@/lib/speaker-portal";

/**
 * Public (no sign-in) functions for the private speaker page. Each one checks
 * the link token on the server and only ever touches the submission that
 * token points to.
 */
const Token = z.string().min(1).max(100);
const Kind = z.enum(["headshot", "slides"]);

export type SpeakerPageData = (SpeakerPageView & { headshotUrl: string | null; slidesUrl: string | null }) | null;

export const getSpeakerPage = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ token: Token }).parse(d))
  .handler(async ({ data }): Promise<SpeakerPageData> => {
    const { cloudPortalStore, signedFileUrl } = await import("@/lib/speaker-portal.server");
    const resolved = await resolveByToken(cloudPortalStore, data.token, new Date());
    if (!resolved) return null;
    return {
      ...toPageView(resolved),
      headshotUrl: await signedFileUrl(SPEAKER_FILE_RULES.headshot.bucket, resolved.row.headshot_path),
      slidesUrl: await signedFileUrl(SPEAKER_FILE_RULES.slides.bucket, resolved.row.slides_path),
    };
  });

export const saveSpeakerDetails = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    token: Token,
    bio: z.string().max(4000),
    sessionTitle: z.string().max(300),
    sessionAbstract: z.string().max(4000),
    travelDetails: z.string().max(2000),
    dietaryNeeds: z.string().max(1000),
  }).parse(d))
  .handler(async ({ data }): Promise<WriteResult> => {
    const { cloudPortalStore } = await import("@/lib/speaker-portal.server");
    const { token, ...input } = data;
    return saveSpeakerText(cloudPortalStore, token, input, new Date());
  });

export type UploadStart = { status: "ok"; bucket: string; path: string; uploadToken: string; contentType: string } | { status: "not_found" | "closed" } | { status: "invalid"; error: string };

export const startSpeakerUpload = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: Token, kind: Kind, fileName: z.string().min(1).max(300), size: z.number().int().positive() }).parse(d))
  .handler(async ({ data }): Promise<UploadStart> => {
    const { cloudPortalStore, createUploadTicket } = await import("@/lib/speaker-portal.server");
    const resolved = await resolveByToken(cloudPortalStore, data.token, new Date());
    if (!resolved) return { status: "not_found" };
    if (resolved.closed) return { status: "closed" };
    const check = checkSpeakerFile(data.kind, data.fileName, data.size);
    if (!check.ok) return { status: "invalid", error: check.error };
    const random = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, "0")).join("");
    const bucket = SPEAKER_FILE_RULES[data.kind].bucket;
    const path = `${filePrefix(resolved.row, data.kind)}${random}.${check.ext}`;
    return { status: "ok", bucket, path, uploadToken: await createUploadTicket(bucket, path), contentType: check.contentType };
  });

export const finishSpeakerUpload = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: Token, kind: Kind, path: z.string().min(1).max(300), fileName: z.string().min(1).max(300) }).parse(d))
  .handler(async ({ data }): Promise<WriteResult | "invalid"> => {
    const { cloudPortalStore, uploadedFileSize, removeFile } = await import("@/lib/speaker-portal.server");
    const resolved = await resolveByToken(cloudPortalStore, data.token, new Date());
    if (!resolved) return "not_found";
    const rule = SPEAKER_FILE_RULES[data.kind];
    if (!ownsFilePath(resolved.row, data.kind, data.path)) return "invalid";
    if (resolved.closed) { await removeFile(rule.bucket, data.path); return "closed"; }
    const size = await uploadedFileSize(rule.bucket, data.path);
    if (size === null) return "invalid";
    if (size > rule.maxBytes) { await removeFile(rule.bucket, data.path); return "invalid"; }
    if (data.kind === "headshot") {
      const old = resolved.row.headshot_path;
      await cloudPortalStore.update(resolved.row.id, { headshot_path: data.path });
      if (old !== data.path) await removeFile(rule.bucket, old);
    } else {
      const old = resolved.row.slides_path;
      await cloudPortalStore.update(resolved.row.id, { slides_path: data.path, slides_name: data.fileName.slice(0, 200) });
      if (old !== data.path) await removeFile(rule.bucket, old);
    }
    return "saved";
  });

/** Signed-in organisers: a short-lived link to a speaker's file. The row is read as the caller, so only owners and editors of the event get one. */
export const getSpeakerFileUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ submissionId: z.string().uuid(), kind: Kind }).parse(d))
  .handler(async ({ data, context }): Promise<string | null> => {
    const { data: row } = await context.supabase.from("speaker_submissions").select("headshot_path, slides_path").eq("id", data.submissionId).maybeSingle();
    if (!row) return null;
    const { signedFileUrl } = await import("@/lib/speaker-portal.server");
    return signedFileUrl(SPEAKER_FILE_RULES[data.kind].bucket, data.kind === "headshot" ? row.headshot_path : row.slides_path, 300);
  });
