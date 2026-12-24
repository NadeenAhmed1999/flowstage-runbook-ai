import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useEvent } from "@/components/event-context";
import { generateRunSheet } from "@/lib/generate-run-sheet.functions";
import { buildOperationsBrief } from "@/lib/event-brief";
import { partNameFor } from "@/lib/event-parts";
import { friendlyAiError } from "@/lib/ai-errors";

export type AiSummaryControl = { loading: boolean; error: string | null; generate: () => void };

/** The one AI summary generation, shared by the header button and the in-place "Generate AI summary" buttons. */
export function useAiSummary(): AiSummaryControl {
  const { event, ops, setAiResult, scheduleHash } = useEvent();
  const generateFn = useServerFn(generateRunSheet);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setLoading(true);
    setError(null);
    const madeFrom = scheduleHash;
    try {
      const sheet = await generateFn({
        data: {
          eventName: event.name,
          eventType: event.type,
          eventDate: event.date,
          eventEndDate: event.endDate,
          sessions: event.sessions.map((s) => ({
            title: s.title,
            startTime: s.startTime,
            durationMin: s.durationMin,
            description: s.description,
            day: s.day,
            part: partNameFor(event.ops?.parts, s.partId),
            speakers: s.speakerIds
              .map((id) => event.speakers.find((p) => p.id === id))
              .filter(Boolean)
              .map((p) => `${p!.name} (${p!.role})`),
            moderators: s.moderatorIds
              .map((id) => event.moderators.find((p) => p.id === id))
              .filter(Boolean)
              .map((p) => `${p!.name} (${p!.role})`),
          })),
          breaks: event.breaks.map((b) => ({
            label: b.label,
            startTime: b.startTime,
            durationMin: b.durationMin,
            day: b.day,
          })),
          sponsors: event.sponsors.map((s) => ({ name: s.name, placement: s.placement })),
          avRequirements: event.avRequirements,
          templateGuidance: event.templateGuidance,
          operationsBrief: buildOperationsBrief(ops),
        },
      });
      setAiResult("runSheet", sheet, madeFrom);
    } catch (e) {
      setError(friendlyAiError(e, "Couldn't generate the AI summary. Try again.").message);
    } finally {
      setLoading(false);
    }
  };

  return { loading, error, generate: () => void generate() };
}
