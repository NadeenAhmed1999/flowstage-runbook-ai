import { useRef, useState } from "react";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Check, Circle, FileText, Loader2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { finishSpeakerUpload, getSpeakerPage, saveSpeakerDetails, startSpeakerUpload, type SpeakerPageData } from "@/lib/speaker-portal.functions";
import { checkSpeakerFile, completedCount, completionPercent, formatDeadline, isItemComplete, SPEAKER_FILE_RULES, SPEAKER_ITEMS, type SpeakerFileKind, type SpeakerItemKey } from "@/lib/speaker-page";

const DESCRIPTION = "A private page for one speaker to send their details to the event organiser.";

export const Route = createFileRoute("/speaker/$token")({
  head: () => ({
    meta: [
      { title: "Speaker details · FlowStage" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Speaker details · FlowStage" },
      { property: "og:description", content: DESCRIPTION },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  loader: ({ params }) => getSpeakerPage({ data: { token: params.token } }),
  component: SpeakerPage,
  errorComponent: SpeakerError,
  notFoundComponent: () => <Shell><Inactive /></Shell>,
});

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</div>
      <footer className="border-t border-border px-4 py-5 text-center text-xs text-muted-foreground">
        <Link to="/" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Made with FlowStage</Link>
      </footer>
    </div>
  );
}

function Inactive() {
  return (
    <div className="rounded-lg border border-border bg-background p-6 text-center">
      <h1 className="text-lg font-semibold text-navy">This link is not active</h1>
      <p className="mt-2 text-sm text-muted-foreground">It may have been replaced or removed. Please ask the event organiser for a new link.</p>
    </div>
  );
}

function SpeakerError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <Shell>
      <div className="rounded-lg border border-border bg-background p-6 text-center">
        <h1 className="text-lg font-semibold text-navy">This page could not be loaded</h1>
        <p className="mt-2 text-sm text-muted-foreground">Please try again in a moment.</p>
        <Button className="mt-4 min-h-11" onClick={() => { void router.invalidate(); reset(); }}>Try again</Button>
      </div>
    </Shell>
  );
}

function SpeakerPage() {
  const data = Route.useLoaderData();
  return <Shell>{data ? <SpeakerForm data={data} /> : <Inactive />}</Shell>;
}

function Section({ itemKey, title, done, children }: { itemKey: SpeakerItemKey; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`item-${itemKey}`} data-testid={`item-${itemKey}`} data-complete={done} className="rounded-lg border border-border bg-background p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={`item-${itemKey}`} className="text-sm font-semibold text-navy">{title}</h2>
        <span className={`inline-flex shrink-0 items-center gap-1 text-xs ${done ? "text-emerald-700" : "text-muted-foreground"}`}>
          {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Circle className="h-3.5 w-3.5" aria-hidden />}
          {done ? "Complete" : "Missing"}
        </span>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function SpeakerForm({ data }: { data: NonNullable<SpeakerPageData> }) {
  const { token } = Route.useParams();
  const router = useRouter();
  const [text, setText] = useState({
    bio: data.bio, sessionTitle: data.sessionTitle, sessionAbstract: data.sessionAbstract, travelDetails: data.travelDetails, dietaryNeeds: data.dietaryNeeds,
  });
  const [savedText, setSavedText] = useState(text);
  const [closed, setClosed] = useState(data.closed);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const dirty = JSON.stringify(text) !== JSON.stringify(savedText);

  const saveFn = useServerFn(saveSpeakerDetails);
  const save = useMutation({
    mutationFn: () => saveFn({ data: { token, ...text } }),
    onSuccess: (result) => {
      if (result === "saved") { setSavedText(text); setMessage({ kind: "ok", text: "Saved. You can come back to this link to make changes." }); void router.invalidate(); }
      else if (result === "closed") { setClosed(true); setMessage({ kind: "error", text: "The deadline has passed, so this was not saved." }); }
      else setMessage({ kind: "error", text: "This link is no longer active. Please ask the organiser for a new one." });
    },
    onError: () => setMessage({ kind: "error", text: "Could not save. Please check the text is not too long and try again." }),
  });

  // Progress reflects what the organiser has received, not unsaved typing.
  const received = { ...savedText, hasHeadshot: data.hasHeadshot, hasSlides: data.hasSlides };
  const done = (key: SpeakerItemKey) => isItemComplete(key, received);
  const field = (key: keyof typeof text) => ({
    value: text[key], disabled: closed,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setMessage(null); setText(t => ({ ...t, [key]: e.target.value })); },
  });

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{data.eventName}</p>
        <h1 className="mt-1 text-2xl font-semibold text-navy break-words">Speaker details for {data.speakerName}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Please send the items below to the event organiser. This page is private to you: only you and the organisers can see what you send.</p>
      </header>

      {closed ? (
        <div role="status" data-testid="deadline-passed" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">The deadline has passed{data.deadline ? ` (${formatDeadline(data.deadline)})` : ""}.</p>
          <p className="mt-1">You can still see what you sent, but it can no longer be changed here. Please contact the organiser.</p>
        </div>
      ) : data.deadline ? (
        <p data-testid="deadline" className="rounded-lg border border-border bg-background p-4 text-sm text-foreground">
          <span className="font-semibold">Deadline: {formatDeadline(data.deadline)}.</span> You can come back to this link and update what you sent until then.
        </p>
      ) : null}

      <div className="rounded-lg border border-border bg-background p-4">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-semibold text-navy" data-testid="progress-text">{completedCount(received)} of {SPEAKER_ITEMS.length} items complete</span>
          <span className="text-muted-foreground">{completionPercent(received)}%</span>
        </div>
        <Progress value={completionPercent(received)} className="mt-3" aria-label="Items complete" />
      </div>

      <Section itemKey="bio" title="Bio" done={done("bio")}>
        <Label htmlFor="bio" className="text-xs text-muted-foreground">A short biography for the programme</Label>
        <Textarea id="bio" rows={5} maxLength={4000} {...field("bio")} />
      </Section>

      <Section itemKey="headshot" title="Headshot" done={done("headshot")}>
        <FileField kind="headshot" token={token} closed={closed} url={data.headshotUrl} name={data.hasHeadshot ? "Headshot" : null} onClosed={() => setClosed(true)} />
      </Section>

      <Section itemKey="session" title="Session title and abstract" done={done("session")}>
        <div className="space-y-1.5">
          <Label htmlFor="sessionTitle" className="text-xs text-muted-foreground">Session title</Label>
          <Input id="sessionTitle" maxLength={300} className="min-h-11" {...field("sessionTitle")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sessionAbstract" className="text-xs text-muted-foreground">Abstract</Label>
          <Textarea id="sessionAbstract" rows={5} maxLength={4000} {...field("sessionAbstract")} />
        </div>
      </Section>

      <Section itemKey="slides" title="Slides" done={done("slides")}>
        <FileField kind="slides" token={token} closed={closed} url={data.slidesUrl} name={data.hasSlides ? data.slidesName ?? "Slides" : null} onClosed={() => setClosed(true)} />
      </Section>

      <Section itemKey="travel" title="Travel details" done={done("travel")}>
        <Label htmlFor="travelDetails" className="text-xs text-muted-foreground">Arrival and departure, or write “None” if you need nothing arranged</Label>
        <Textarea id="travelDetails" rows={3} maxLength={2000} {...field("travelDetails")} />
      </Section>

      <Section itemKey="dietary" title="Dietary needs" done={done("dietary")}>
        <Label htmlFor="dietaryNeeds" className="text-xs text-muted-foreground">Allergies or preferences, or write “None”</Label>
        <Textarea id="dietaryNeeds" rows={2} maxLength={1000} {...field("dietaryNeeds")} />
      </Section>

      {!closed && (
        <div className="sticky bottom-0 -mx-4 border-t border-border bg-surface/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6">
          {message && <p role="status" className={`mb-2 text-sm ${message.kind === "ok" ? "text-emerald-700" : "text-destructive"}`}>{message.text}</p>}
          <Button className="min-h-11 w-full sm:w-auto" disabled={save.isPending || !dirty} onClick={() => save.mutate()}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            {dirty ? "Save details" : "All changes saved"}
          </Button>
        </div>
      )}
    </div>
  );
}

function FileField({ kind, token, closed, url, name, onClosed }: { kind: SpeakerFileKind; token: string; closed: boolean; url: string | null; name: string | null; onClosed: () => void }) {
  const router = useRouter();
  const rule = SPEAKER_FILE_RULES[kind];
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const start = useServerFn(startSpeakerUpload);
  const finish = useServerFn(finishSpeakerUpload);

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const check = checkSpeakerFile(kind, file.name, file.size);
      if (!check.ok) throw new Error(check.error);
      const ticket = await start({ data: { token, kind, fileName: file.name, size: file.size } });
      if (ticket.status === "closed") { onClosed(); throw new Error("The deadline has passed, so this was not uploaded."); }
      if (ticket.status === "not_found") throw new Error("This link is no longer active. Please ask the organiser for a new one.");
      if (ticket.status === "invalid") throw new Error(ticket.error);
      if (ticket.status !== "ok") throw new Error("Upload failed. Please try again.");
      const sent = await supabase.storage.from(ticket.bucket).uploadToSignedUrl(ticket.path, ticket.uploadToken, file, { contentType: ticket.contentType });
      if (sent.error) throw new Error(`Upload failed. Please check the file is ${rule.hint}.`);
      const result = await finish({ data: { token, kind, path: ticket.path, fileName: file.name } });
      if (result === "closed") { onClosed(); throw new Error("The deadline has passed, so this was not uploaded."); }
      if (result !== "saved") throw new Error("Upload failed. Please try again.");
    },
    onMutate: () => setError(null),
    onSuccess: () => router.invalidate(),
    onError: (e) => setError(e instanceof Error ? e.message : "Upload failed. Please try again."),
    onSettled: () => { if (input.current) input.current.value = ""; },
  });

  const label = kind === "headshot" ? "headshot" : "slides";
  return (
    <div className="space-y-3">
      {name && (kind === "headshot" && url
        ? <img suppressHydrationWarning src={url} alt="Your headshot" width={96} height={96} className="h-24 w-24 rounded-lg border border-border object-cover" />
        : <p className="flex min-w-0 items-center gap-2 text-sm text-foreground"><FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            {url ? <a suppressHydrationWarning href={url} target="_blank" rel="noreferrer" className="min-w-0 truncate underline underline-offset-4">{name}</a> : <span className="min-w-0 truncate">{name}</span>}
          </p>)}
      {!closed && <>
        <input ref={input} type="file" accept={rule.accept} className="sr-only" aria-label={`Choose ${label} file`}
          onChange={(e) => { const file = e.target.files?.[0]; if (file) upload.mutate(file); }} />
        <Button type="button" variant="outline" className="min-h-11" disabled={upload.isPending} onClick={() => input.current?.click()}>
          {upload.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Upload className="mr-2 h-4 w-4" aria-hidden />}
          {upload.isPending ? "Uploading…" : name ? `Replace ${label}` : `Upload ${label}`}
        </Button>
        <p className="text-xs text-muted-foreground">{rule.hint}</p>
      </>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
