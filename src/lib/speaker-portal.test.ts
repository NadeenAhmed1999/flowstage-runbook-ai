import { describe, expect, it } from "vitest";
import { checkSpeakerFile, completionPercent, EMPTY_SUBMISSION, eventCompletion, isDeadlinePassed, missingItems } from "./speaker-page";
import { ownsFilePath, resolveByToken, saveSpeakerText, toPageView, type PortalStore, type SubmissionRow } from "./speaker-portal";

const TOKEN_A = "a".repeat(64);
const TOKEN_B = "b".repeat(64);
const NOW = new Date("2027-02-10T12:00:00Z");

function row(patch: Partial<SubmissionRow>): SubmissionRow {
  return { id: "sub", event_id: "event-1", person_id: "p", token: TOKEN_A, deadline: null, bio: "", session_title: "", session_abstract: "",
    travel_details: "", dietary_needs: "", headshot_path: null, slides_path: null, slides_name: null, ...patch };
}

/** Invented in-memory event with two speakers; `speakers` is the saved roster. */
function fakeStore() {
  const rows = [
    row({ id: "sub-a", person_id: "ivy", token: TOKEN_A, bio: "Ivy grows ferns." }),
    row({ id: "sub-b", person_id: "oak", token: TOKEN_B, bio: "Oak keeps bees.", travel_details: "Arrives by train", dietary_needs: "Vegan" }),
  ];
  const speakers: Record<string, string> = { ivy: "Ivy Marsh", oak: "Oak Linden" };
  const store: PortalStore = {
    findByToken: async token => rows.find(r => r.token === token) ?? null,
    speakerOf: async (_event, personId) => speakers[personId] ? { eventName: "Willow Forum", speakerName: speakers[personId] } : null,
    update: async (id, patch) => { Object.assign(rows.find(r => r.id === id)!, patch); },
  };
  return { rows, speakers, store };
}

const text = { bio: " New bio ", sessionTitle: "Soil", sessionAbstract: "About soil", travelDetails: "", dietaryNeeds: "None" };

describe("speaker completion", () => {
  it("is 0% with nothing sent and lists every item as missing", () => {
    expect(completionPercent(EMPTY_SUBMISSION)).toBe(0);
    expect(completionPercent(null)).toBe(0);
    expect(missingItems(null)).toEqual(["Bio", "Headshot", "Slides", "Session title and abstract", "Travel details", "Dietary needs"]);
  });
  it("counts each of the six items once, ignoring blank text", () => {
    const half = { ...EMPTY_SUBMISSION, bio: "Bio", hasHeadshot: true, dietaryNeeds: "None", travelDetails: "   " };
    expect(completionPercent(half)).toBe(50);
    expect(missingItems(half)).toEqual(["Slides", "Session title and abstract", "Travel details"]);
  });
  it("needs both title and abstract for the session item", () => {
    expect(missingItems({ ...EMPTY_SUBMISSION, sessionTitle: "Soil" })).toContain("Session title and abstract");
    expect(missingItems({ ...EMPTY_SUBMISSION, sessionTitle: "Soil", sessionAbstract: "About soil" })).not.toContain("Session title and abstract");
  });
  it("reaches 100% when everything is there", () => {
    expect(completionPercent({ bio: "b", sessionTitle: "t", sessionAbstract: "a", travelDetails: "tr", dietaryNeeds: "d", hasHeadshot: true, hasSlides: true })).toBe(100);
  });
  it("adds up the event figure, counting speakers without a link as nothing sent", () => {
    const done = { bio: "b", sessionTitle: "t", sessionAbstract: "a", travelDetails: "tr", dietaryNeeds: "d", hasHeadshot: true, hasSlides: true };
    expect(eventCompletion(["ivy", "oak", "elm"], { ivy: done, oak: { ...EMPTY_SUBMISSION, bio: "b", hasSlides: true, dietaryNeeds: "x" } })).toEqual({ done: 9, total: 18, percent: 50 });
    expect(eventCompletion([], {})).toEqual({ done: 0, total: 0, percent: 0 });
  });
});

describe("token isolation", () => {
  it("token A only ever returns A's submission, never B's", async () => {
    const { store } = fakeStore();
    const a = toPageView((await resolveByToken(store, TOKEN_A, NOW))!);
    expect(a).toMatchObject({ speakerName: "Ivy Marsh", bio: "Ivy grows ferns.", travelDetails: "", dietaryNeeds: "" });
    expect(JSON.stringify(a)).not.toMatch(/Oak|bees|train|Vegan/);
  });
  it("the page view carries no ids, token, file paths or schedule", async () => {
    const { store } = fakeStore();
    const view = toPageView((await resolveByToken(store, TOKEN_B, NOW))!);
    expect(Object.keys(view).sort()).toEqual(["bio", "closed", "deadline", "dietaryNeeds", "eventName", "hasHeadshot", "hasSlides", "sessionAbstract", "sessionTitle", "slidesName", "speakerName", "travelDetails"]);
    expect(JSON.stringify(view)).not.toMatch(/sub-b|event-1|b{64}/);
  });
  it("writing with token A changes only A", async () => {
    const { store, rows } = fakeStore();
    expect(await saveSpeakerText(store, TOKEN_A, text, NOW)).toBe("saved");
    expect(rows[0]).toMatchObject({ bio: "New bio", session_title: "Soil", dietary_needs: "None" });
    expect(rows[1]).toMatchObject({ bio: "Oak keeps bees.", travel_details: "Arrives by train", dietary_needs: "Vegan", session_title: "" });
  });
  it("rejects unknown, malformed and id-shaped tokens without a lookup", async () => {
    const { store } = fakeStore();
    let lookups = 0;
    const counting: PortalStore = { ...store, findByToken: async t => { lookups++; return store.findByToken(t); } };
    for (const bad of ["", "sub-a", "ivy", "event-1", TOKEN_A.toUpperCase(), TOKEN_A + "a", null, undefined, 42]) expect(await resolveByToken(counting, bad, NOW)).toBeNull();
    expect(lookups).toBe(0);
    expect(await resolveByToken(counting, "c".repeat(64), NOW)).toBeNull();
    expect(await saveSpeakerText(store, "c".repeat(64), text, NOW)).toBe("not_found");
  });
  it("only accepts file paths inside the submission's own folder", () => {
    const a = { id: "sub-a", event_id: "event-1" };
    expect(ownsFilePath(a, "headshot", "event-1/sub-a/headshot-0123456789abcdef01234567.png")).toBe(true);
    expect(ownsFilePath(a, "headshot", "event-1/sub-b/headshot-0123456789abcdef01234567.png")).toBe(false);
    expect(ownsFilePath(a, "headshot", "event-1/sub-a/slides-0123456789abcdef01234567.pdf")).toBe(false);
    expect(ownsFilePath(a, "headshot", "event-1/sub-a/headshot-../../sub-b/x.png")).toBe(false);
  });
});

describe("regenerated and removed links", () => {
  it("the old link stops working and the new one opens the same submission", async () => {
    const { store, rows } = fakeStore();
    const fresh = "d".repeat(64);
    rows[0].token = fresh; // what regenerate does in the database
    expect(await resolveByToken(store, TOKEN_A, NOW)).toBeNull();
    expect(await saveSpeakerText(store, TOKEN_A, text, NOW)).toBe("not_found");
    expect((await resolveByToken(store, fresh, NOW))?.row.bio).toBe("Ivy grows ferns.");
  });
  it("stops working when the speaker is removed from the event", async () => {
    const { store, speakers, rows } = fakeStore();
    delete speakers["ivy"];
    expect(await resolveByToken(store, TOKEN_A, NOW)).toBeNull();
    expect(await saveSpeakerText(store, TOKEN_A, text, NOW)).toBe("not_found");
    expect(rows[0].bio).toBe("Ivy grows ferns.");
  });
  it("keeps the submission when the speaker is renamed", async () => {
    const { store, speakers } = fakeStore();
    speakers["ivy"] = "Ivy Marsh-Reed";
    expect(toPageView((await resolveByToken(store, TOKEN_A, NOW))!)).toMatchObject({ speakerName: "Ivy Marsh-Reed", bio: "Ivy grows ferns." });
  });
});

describe("deadline", () => {
  it("is open with no deadline, on the day, and until the date has ended everywhere", () => {
    expect(isDeadlinePassed(null, NOW)).toBe(false);
    expect(isDeadlinePassed("2027-02-10", NOW)).toBe(false);
    expect(isDeadlinePassed("2027-02-09", new Date("2027-02-10T11:59:59Z"))).toBe(false);
    expect(isDeadlinePassed("2027-02-09", new Date("2027-02-10T12:00:00Z"))).toBe(true);
    expect(isDeadlinePassed("not a date", NOW)).toBe(false);
  });
  it("after the deadline the page still opens but nothing can be changed", async () => {
    const { store, rows } = fakeStore();
    rows[0].deadline = "2027-02-01";
    expect(toPageView((await resolveByToken(store, TOKEN_A, NOW))!)).toMatchObject({ closed: true, bio: "Ivy grows ferns.", deadline: "2027-02-01" });
    expect(await saveSpeakerText(store, TOKEN_A, text, NOW)).toBe("closed");
    expect(rows[0].bio).toBe("Ivy grows ferns.");
  });
  it("before the deadline speakers can come back and update", async () => {
    const { store, rows } = fakeStore();
    rows[0].deadline = "2027-03-01";
    expect(await saveSpeakerText(store, TOKEN_A, text, NOW)).toBe("saved");
    expect(await saveSpeakerText(store, TOKEN_A, { ...text, bio: "Second version" }, NOW)).toBe("saved");
    expect(rows[0].bio).toBe("Second version");
  });
});

describe("file limits", () => {
  it("allows images for headshots and PDF, PPTX or KEY for slides, within size", () => {
    expect(checkSpeakerFile("headshot", "Me.JPG", 1000)).toMatchObject({ ok: true, ext: "jpg", contentType: "image/jpeg" });
    expect(checkSpeakerFile("headshot", "me.pdf", 1000).ok).toBe(false);
    expect(checkSpeakerFile("headshot", "me.png", 6 * 1024 * 1024).ok).toBe(false);
    expect(checkSpeakerFile("slides", "talk.key", 1000)).toMatchObject({ ok: true, contentType: "application/vnd.apple.keynote" });
    expect(checkSpeakerFile("slides", "talk.pptx", 1000).ok).toBe(true);
    expect(checkSpeakerFile("slides", "talk.exe", 1000).ok).toBe(false);
    expect(checkSpeakerFile("slides", "talk.pdf", 51 * 1024 * 1024).ok).toBe(false);
  });
});
