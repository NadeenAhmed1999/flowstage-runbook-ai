import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useAuthState } from "@/components/app-shell/account-menu";
import { useSavedEvent } from "@/hooks/use-saved-event";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { createSpeakerLinks, listSpeakerLinks, regenerateSpeakerLink, setAllSpeakerDeadlines, setSpeakerDeadline, type SpeakerLink } from "@/lib/speaker-links";
import { getSpeakerFileUrl } from "@/lib/speaker-portal.functions";
import { completedCount, completionPercent, eventCompletion, isDeadlinePassed, missingItems, SPEAKER_ITEMS, speakerLinkPath } from "@/lib/speaker-page";

const NOT_ALLOWED = "Only the event owner and editors can manage speaker links.";

/** Speaker links for the saved event in memory. Links exist only for saved events and signed-in owners or editors. */
export function useSpeakerLinks() {
  const { userId, ready } = useAuthState();
  const { savedId, status } = useSavedEvent();
  const queryClient = useQueryClient();
  const available = ready && !!userId && !!savedId;
  const queryKey = ["speaker-links", savedId, userId];
  const query = useQuery({ queryKey, queryFn: () => listSpeakerLinks(savedId!), enabled: available });
  const byPerson: Record<string, SpeakerLink | undefined> = Object.fromEntries((query.data ?? []).map(link => [link.personId, link]));
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  return { available, ready, signedIn: !!userId, savedId, unsavedChanges: status !== "saved", byPerson, loading: available && query.isLoading, failed: query.isError, refresh };
}

type Links = ReturnType<typeof useSpeakerLinks>;

export function SpeakerItemsSummary({ links, speakerIds }: { links: Links; speakerIds: string[] }) {
  const [deadline, setDeadline] = useState("");
  const missing = speakerIds.filter(id => !links.byPerson[id]);
  const create = useMutation({
    mutationFn: () => createSpeakerLinks(links.savedId!, missing, deadline || null),
    onSuccess: () => { toast.success("Speaker links created"); void links.refresh(); },
    onError: () => toast.error(NOT_ALLOWED),
  });
  const applyAll = useMutation({
    mutationFn: () => setAllSpeakerDeadlines(links.savedId!, deadline || null),
    onSuccess: () => { toast.success(deadline ? "Deadline set for all speakers" : "Deadline removed for all speakers"); void links.refresh(); },
    onError: () => toast.error(NOT_ALLOWED),
  });

  if (speakerIds.length === 0) return null;
  if (!links.available) {
    return (
      <div data-testid="speaker-links-unavailable" className="rounded-lg border border-dashed border-border bg-surface p-4 text-sm text-muted-foreground">
        <p className="font-semibold text-navy">Private speaker links</p>
        <p className="mt-1">Each speaker can get a private link to send their bio, headshot, slides, session title and abstract, travel details and dietary needs. {links.signedIn ? "Save this event first to create the links." : "Sign in and save this event first to create the links."}</p>
      </div>
    );
  }
  const total = eventCompletion(speakerIds, links.byPerson);
  return (
    <div data-testid="speaker-items-summary" className="rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-navy">Speaker items complete: {total.done} of {total.total} ({total.percent}%)</p>
          <p className="mt-1 text-xs text-muted-foreground">Bio, headshot, slides, session title and abstract, travel details and dietary needs, sent by speakers through their private link.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-muted-foreground">Deadline for all speakers
            <Input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} className="mt-1 min-h-11 w-44" />
          </label>
          <Button variant="outline" className="min-h-11" disabled={applyAll.isPending} onClick={() => applyAll.mutate()}>{deadline ? "Apply to all" : "Remove for all"}</Button>
          {missing.length > 0 && <Button className="min-h-11" disabled={create.isPending} onClick={() => create.mutate()}>Create {missing.length === speakerIds.length ? "speaker links" : `${missing.length} missing link${missing.length === 1 ? "" : "s"}`}</Button>}
        </div>
      </div>
      {links.failed && <p className="mt-3 text-sm text-destructive">Speaker items could not be loaded.</p>}
      {links.unsavedChanges && <p className="mt-3 text-xs text-muted-foreground">You have unsaved changes. A link only works for speakers in the saved event, so save after adding or removing speakers.</p>}
    </div>
  );
}

export function SpeakerItemsRow({ links, personId, name }: { links: Links; personId: string; name: string }) {
  const link = links.byPerson[personId];
  const [confirming, setConfirming] = useState(false);
  const fileUrl = useServerFn(getSpeakerFileUrl);
  const regenerate = useMutation({
    mutationFn: () => regenerateSpeakerLink(link!.id),
    onSuccess: () => { toast.success(`New link made for ${name}. The old link no longer works.`); void links.refresh(); },
    onError: () => toast.error(NOT_ALLOWED),
  });
  const deadline = useMutation({
    mutationFn: (value: string) => setSpeakerDeadline(link!.id, value || null),
    onSuccess: () => links.refresh(),
    onError: () => toast.error(NOT_ALLOWED),
  });
  const openFile = useMutation({
    mutationFn: (kind: "headshot" | "slides") => fileUrl({ data: { submissionId: link!.id, kind } }),
    onSuccess: (url) => { if (url) window.open(url, "_blank", "noopener"); else toast.error("This file is not available."); },
    onError: () => toast.error("This file could not be opened."),
  });

  if (!links.available || links.loading) return null;
  if (!link) return <p className="text-xs text-muted-foreground md:col-span-2">No private link yet. Use “Create speaker links” above.</p>;

  const missing = missingItems(link);
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${speakerLinkPath(link!.token)}`);
      toast.success(`Link for ${name} copied`);
    } catch { toast.error("Could not copy the link."); }
  }

  return (
    <div data-testid={`speaker-items-${personId}`} className="rounded-lg border border-border bg-surface p-3 md:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{completedCount(link)} of {SPEAKER_ITEMS.length} items · {completionPercent(link)}%</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{missing.length === 0 ? "Complete" : `Missing: ${missing.join(", ").toLowerCase()}`}</p>
          {(link.hasHeadshot || link.hasSlides) && <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
            {link.hasHeadshot && <button type="button" className="min-h-11 underline underline-offset-4 md:min-h-0" onClick={() => openFile.mutate("headshot")}>View headshot</button>}
            {link.hasSlides && <button type="button" className="min-h-11 underline underline-offset-4 md:min-h-0" onClick={() => openFile.mutate("slides")}>Download slides</button>}
          </p>}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-muted-foreground">Deadline{isDeadlinePassed(link.deadline, new Date()) ? " (passed)" : ""}
            <Input type="date" aria-label={`Deadline for ${name}`} defaultValue={link.deadline ?? ""} key={link.deadline ?? "none"} className="mt-1 min-h-11 w-40"
              onBlur={e => { if (e.target.value !== (link.deadline ?? "")) deadline.mutate(e.target.value); }} />
          </label>
          <Button variant="outline" className="min-h-11" onClick={copy}><Copy className="mr-2 h-4 w-4" aria-hidden />Copy link</Button>
          <Button variant="outline" className="min-h-11" disabled={regenerate.isPending} onClick={() => setConfirming(true)}><RefreshCw className="mr-2 h-4 w-4" aria-hidden />Regenerate</Button>
        </div>
      </div>
      {(link.bio || link.sessionTitle || link.sessionAbstract || link.travelDetails || link.dietaryNeeds) && (
        <details className="mt-2 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center text-xs text-muted-foreground md:min-h-0">Show what {name} sent</summary>
          <dl className="mt-2 space-y-2 break-words">
            {([["Bio", link.bio], ["Session title", link.sessionTitle], ["Abstract", link.sessionAbstract], ["Travel details", link.travelDetails], ["Dietary needs", link.dietaryNeeds]] as const)
              .filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap text-foreground">{value}</dd></div>)}
          </dl>
        </details>
      )}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Make a new link for {name}?</AlertDialogTitle>
            <AlertDialogDescription>The current link stops working straight away. What {name} already sent is kept, and you will need to send them the new link.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => regenerate.mutate()}>Make new link</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
