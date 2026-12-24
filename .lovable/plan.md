# Getting FlowStage data ready for a read-only API

## Recommendation in one paragraph

Do not split events into separate tables now. Keep `event_meta` and `ops` as they are, and make the data API-ready with two small jobs: tighten one access helper in the database, and lock in the id rules with tests. Everything else (a clean, consistently named read shape, time zones, the API itself) is better done when the API is actually built, as one piece of code that sits on top of the saved JSON. Nothing in this plan changes how events load or save.

## What I checked (current state)

- **Tables:** `events` (title, `event_meta`, `ops`, `ai_results`, created/updated times), `event_collaborators` (editor or viewer), `speaker_submissions`.
- **Saved data today:** 5 events, 1 owner, 0 collaborator rows. Every saved event is already model version 2. The largest `ops` is about 18 KB.
- **Ids inside the JSON:** every part, programme item, person, room and sponsor already has an id. In all 5 saved events they are unique within the event.
- **Ids across events:** not unique. Two saved events share the same item and person ids (for example `d2-open`, `p-okafor`), because a duplicate keeps the ids of its source. Part ids are also predictable (`part-main`, `part-import-group-0`).
- **Names inside the JSON:** two styles coexist. The older session shape uses `startTime`, `durationMin`, `speakerIds`; the operational model uses `start`, `end`, `speakers`. Database columns use snake_case, the JSON uses camelCase.
- **Times:** sessions store a day number plus `HH:MM`; the event stores a start date. No time zone is stored anywhere.
- **Timestamps:** `events` and `speaker_submissions` have created and updated times kept current automatically; `event_collaborators` has a created time only. This is already consistent enough.
- **Access rules:** events are readable by the owner, editors and viewers; editable by owner and editors; speaker submissions by owner and editors only. Signed-out visitors cannot read any of the three tables.
- **Access helper:** `event_access(event, user)` can currently be called by anyone, including signed-out visitors, with any user id.
- **Assistant connection:** the project already has an assistant-facing endpoint (`/mcp`) with sign-in through the app's own accounts. It has one tool (generate a run-of-show) and reads no saved data.
- **Statuses:** programme items already carry a status (`planned`, `ready`, `in_progress`, `complete`, `delayed`, `at_risk`) in the JSON. Speaker deadlines live on `speaker_submissions`. There are no tasks.

## Why not separate tables now

- Saving is "write the whole event at once". Separate tables for parts, sessions, speakers and sponsors would need every save to write both forms, or a rewrite of save, load, `migrateOps`, duplicate, import and the device draft. That is the riskiest possible change against "existing events must load and save exactly as today".
- At 18 KB per event, an API can read one row and return a clean shape instantly. Tables add nothing for a read-only API over a single event.
- Tables become worth it only when one of these appears: questions across many events ("every session this speaker has in any event"), several people editing different sessions at once, or tasks that change independently of the schedule. `speaker_submissions` is the right pattern for that: a new table keyed by event id plus the id inside the JSON, leaving the event JSON alone.

## Jobs

### Job 1: Tighten the access helper (worth doing now) — about 2 to 3 credits

One small, additive database change. No table, column or policy changes.

- Stop signed-out visitors from calling `event_access`. Signed-in use stays, because the access rules themselves depend on it.
- Pin the lookup path on `touch_updated_at` (a standing warning from the automatic database check).
- Re-run the database check and confirm signed-in save, load and duplicate still work, and that a signed-out call is refused.

Why now: it is a real gap today, independent of any API.

### Job 2: Lock in the id rules with tests (worth doing now) — about 3 to 4 credits

Code and tests only. No database change, no change to stored JSON.

- Write down the rule: an id inside an event is unique within that event only; the full address of anything is "event id + inner id". Record it in the project notes.
- Add tests that part, item, person, room and sponsor ids survive save, reload and save again unchanged, for the version 1 fixture (through `migrateOps`), a version 2 event and an imported multi-part event.
- Add a test that a duplicated event keeps working with the same inner ids under a new event id.
- Add a check, used in tests only, that reports duplicate ids inside one event. It reports; it never rewrites saved data.

Why now: speaker links already depend on person ids staying stable, and a later API depends on all of them. Today nothing guards this.

### Job 3: One read shape for the API (do when the API is built) — about 5 to 7 credits

Code only. One pure function that turns a saved event into a clean, consistently named, read-only shape, plus a snapshot test.

- Consistent names (one style), with event, parts, sessions, breaks, people (with their roles per session), sponsors and rooms.
- Every entry carries its inner id and its event id.
- An explicit allow-list of what leaves the app. Left out by default: budget lines, AI prompt guidance, AI results, dismissed checks, internal fingerprints, speaker link codes, and speakers' travel and dietary details.
- Times returned as local date plus local time, marked as "time zone not recorded".

Why later: the right shape depends on what the assistants should be able to ask. Building it now risks guessing wrong, and it costs the same later.

### Job 4: Time zone on the event (only if the API needs exact moments) — about 4 to 6 credits

An optional time zone field in the event details, empty on old events. This adds a field to the event JSON, so it needs your explicit approval, a setup-page field and a decision on the default. Not needed for a schedule-reading API that returns local times.

### Not in this plan: the API itself — roughly 8 to 12 credits when you want it

Read tools added to the existing assistant endpoint, each reading as the signed-in person so the existing access rules decide what they see.

Estimates are based on recent jobs in this chat (3.4 to 12.4 credits each) and can move by a few credits either way.

## Tasks, deadlines and statuses

- **Statuses:** already exist per programme item. Nothing to prepare.
- **Deadlines:** only the speaker deadline exists, on its own table. Nothing to prepare.
- **Tasks:** leave for later. When they come, give them their own table keyed by event id plus an optional inner id (session, person or part), like speaker submissions. Job 2 is the only preparation they need.

## What would block a safe API today

1. `event_access` is callable while signed out, with any user id (fixed by Job 1).
2. Inner ids repeat across events and some are guessable, so an API must never look anything up by inner id alone.
3. No time zone is stored, so exact start moments cannot be given honestly.
4. The saved JSON mixes schedule data with internal and sensitive fields, so an API must use an allow-list rather than return the JSON as stored.
5. Speaker submissions hold personal details and are limited to owner and editors; an API must keep that rule and must skip rows for people no longer in the event, which stay in the table.
6. Sharing with collaborators exists in the database but has never been used (0 rows), so viewer and editor access is unproven with real accounts. It should be tested with two accounts before any API relies on it.
7. Saves are whole-event, last one wins, with no version number. Fine for reading; the updated time is the only change marker an API could offer.
8. The API must read as the signed-in person. Using the app's privileged server access for reads would bypass every access rule above.

## Technical details

- Job 1 SQL (one migration): `revoke execute on function public.event_access(uuid, uuid) from public, anon; grant execute on function public.event_access(uuid, uuid) to authenticated, service_role;` and `alter function public.touch_updated_at() set search_path = public;`. Policies call `event_access` as `authenticated`, and no policy targets `anon`, so signed-out reads keep returning nothing rather than failing.
- Residual after Job 1: a signed-in user can still ask `event_access` about another user id. Closing that means a one-argument variant using `auth.uid()` and rewriting the policies on all three tables; left out as larger than "smallest safe".
- Job 2 tests sit beside `event-parts.test.ts` and `event-draft.test.ts`, reuse `__fixtures__/legacy-snapshot.json`, and go through `eventRowOf` / `eventFromSaved` / `resolveOps`. No change to `migrateOps`, import, prompts or run-of-show code.
- Job 3 would be `src/lib/event-read-shape.ts`, built on `eventFromSaved` and `talentSummary`, with a fixture snapshot; later API tools in `src/lib/mcp/tools` call it after reading the row with the caller's own session.
- How the existing `/mcp` tool handlers obtain a per-user database session has not been checked; that is the first step of the API job.

## Optional ideas

- A `timezone` key in `event_meta` (Job 4).
- An `updated_at` column on `event_collaborators`, only if sharing changes ever need to be listed.
