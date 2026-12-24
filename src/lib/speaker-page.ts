/**
 * Pure rules for the private speaker page: what counts as complete, the
 * deadline, and which files are accepted. Shared by the Talent page, the
 * speaker page and the server checks.
 */
export type SpeakerItemKey = "bio" | "headshot" | "slides" | "session" | "travel" | "dietary";

export const SPEAKER_ITEMS: { key: SpeakerItemKey; label: string }[] = [
  { key: "bio", label: "Bio" },
  { key: "headshot", label: "Headshot" },
  { key: "slides", label: "Slides" },
  { key: "session", label: "Session title and abstract" },
  { key: "travel", label: "Travel details" },
  { key: "dietary", label: "Dietary needs" },
];

export type SpeakerSubmissionFields = {
  bio: string;
  sessionTitle: string;
  sessionAbstract: string;
  travelDetails: string;
  dietaryNeeds: string;
  hasHeadshot: boolean;
  hasSlides: boolean;
};

export const EMPTY_SUBMISSION: SpeakerSubmissionFields = {
  bio: "", sessionTitle: "", sessionAbstract: "", travelDetails: "", dietaryNeeds: "", hasHeadshot: false, hasSlides: false,
};

const filled = (value: string) => value.trim().length > 0;

export function isItemComplete(key: SpeakerItemKey, s: SpeakerSubmissionFields): boolean {
  switch (key) {
    case "bio": return filled(s.bio);
    case "headshot": return s.hasHeadshot;
    case "slides": return s.hasSlides;
    case "session": return filled(s.sessionTitle) && filled(s.sessionAbstract);
    case "travel": return filled(s.travelDetails);
    case "dietary": return filled(s.dietaryNeeds);
  }
}

/** Labels of the items still missing; a speaker without a submission is missing everything. */
export function missingItems(s: SpeakerSubmissionFields | null | undefined): string[] {
  return SPEAKER_ITEMS.filter(item => !isItemComplete(item.key, s ?? EMPTY_SUBMISSION)).map(item => item.label);
}

export function completedCount(s: SpeakerSubmissionFields | null | undefined): number {
  return SPEAKER_ITEMS.length - missingItems(s).length;
}

export function completionPercent(s: SpeakerSubmissionFields | null | undefined): number {
  return Math.round((completedCount(s) / SPEAKER_ITEMS.length) * 100);
}

/** Event-level figure: completed items across all current speakers; speakers without a link count as nothing sent. */
export function eventCompletion(speakerIds: string[], byPerson: Record<string, SpeakerSubmissionFields | undefined>) {
  const total = speakerIds.length * SPEAKER_ITEMS.length;
  const done = speakerIds.reduce((sum, id) => sum + completedCount(byPerson[id]), 0);
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/**
 * The deadline is a calendar date (YYYY-MM-DD). It stays open until that date
 * has ended everywhere on Earth (UTC-12), so it never closes early for a speaker.
 */
export function isDeadlinePassed(deadline: string | null | undefined, now: Date): boolean {
  if (!deadline || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return false;
  const start = Date.parse(`${deadline}T00:00:00Z`);
  if (Number.isNaN(start)) return false;
  return now.getTime() >= start + 36 * 60 * 60 * 1000;
}

export function formatDeadline(deadline: string): string {
  const date = new Date(`${deadline}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? deadline : date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Link tokens are 64 lowercase hex characters made by the database. */
export const isTokenShape = (token: unknown): token is string => typeof token === "string" && /^[a-f0-9]{64}$/.test(token);

export const speakerLinkPath = (token: string) => `/speaker/${token}`;

export type SpeakerFileKind = "headshot" | "slides";

export const SPEAKER_FILE_RULES: Record<SpeakerFileKind, { bucket: string; maxBytes: number; maxLabel: string; types: Record<string, string>; accept: string; hint: string }> = {
  headshot: {
    bucket: "speaker-headshots", maxBytes: 5 * 1024 * 1024, maxLabel: "5 MB",
    types: { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" },
    accept: ".jpg,.jpeg,.png,.webp", hint: "JPG, PNG or WebP, up to 5 MB",
  },
  slides: {
    bucket: "speaker-slides", maxBytes: 50 * 1024 * 1024, maxLabel: "50 MB",
    types: {
      pdf: "application/pdf",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      key: "application/vnd.apple.keynote",
    },
    accept: ".pdf,.pptx,.key", hint: "PDF, PPTX or KEY, up to 50 MB",
  },
};

/** Checks a file by extension and size; the storage bucket enforces the same limits again. */
export function checkSpeakerFile(kind: SpeakerFileKind, fileName: string, size: number): { ok: true; ext: string; contentType: string } | { ok: false; error: string } {
  const rule = SPEAKER_FILE_RULES[kind];
  const ext = fileName.includes(".") ? fileName.split(".").pop()!.toLowerCase() : "";
  const contentType = rule.types[ext];
  if (!contentType) return { ok: false, error: `Please choose a ${rule.hint.split(",")[0]} file.` };
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: "This file is empty." };
  if (size > rule.maxBytes) return { ok: false, error: `This file is larger than ${rule.maxLabel}.` };
  return { ok: true, ext, contentType };
}
