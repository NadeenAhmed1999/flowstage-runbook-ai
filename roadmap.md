# FlowStage roadmap

## Current: Job D navigation tidy-ups only
- [x] Compact phone view/track controls, card menu and venue summary; compact fixed-start control
- [x] Compact screen document heading with print-only formal title; tab fade and selected-tab scrolling
- [x] 244 tests, build/typecheck, AGENTS.md and clean 390px/1280px browser checks; no network writes

## Current: Job C navigation only
- [x] URL-backed Full document tabs, grouped checks, collapsed phone cards, day filters and Jump to now
- [x] Existing generation/persistence unchanged; 242 tests, build/typecheck, phone/desktop browser checks, no network writes

## Current: private-beta clean-up only
- [x] Gate live-log timing prompts to the item's real calendar day; test valid and invalid dates
- [x] Label generated cues as suggestions and prefer user-entered notes
- [x] Remove the revision label; add password reset request/update forms
- [x] Remove stale package-lock; all 210 tests and typecheck passed; 390px live-log/cue/revision/reset-request checks passed without real emails or password updates

## Current: live log only
- [x] Actual start/end helpers, row controls/chips/Undo, threshold toasts and prefilled existing shift dialog
- [x] Saved event/draft/backup round-trips; 208 tests and typecheck; 390px main tab and 1280px full document checks with no network writes

## Current: Running late only
- [x] Supplied shift helper/tests, optional item pin, and JSON persistence compatibility
- [x] Run-of-show dialog, cuts/shortfall preview, confirmed pin override, latest-end limit, draft updates and Undo
- [x] All 200 tests passed; preview build OK; sample +15/Undo, break recovery, fixed-start shortfall/trim/override, latest-end refusal and draft/pin reload passed at 390/1280 with no writes or page errors
- No database, AI, import, or other screen changes; latest-end limit applies in this view only.

## Current: bounded AI session people fix
- [x] Forgiving session name validation, fallback-only role merge, and explicit fallback instructions
- [x] Constrain import grid, error text and source-preview header intrinsic widths
- [x] All 147 tests passed (143 existing + 4 people regressions), preview build OK; read-only signed-out 390/1280 import page had no horizontal scroll or page errors; no uploads or saves
- Real Word/AI interpretation and populated error/source-preview browser checks are unavailable without an upload; deterministic Excel, snapshots and briefing prompt stay untouched.

## Current: bounded Word/AI fallback fix
- [x] Accept missing AI-mapped dates; reuse advisory date warnings and the editable review for Word
- [x] Clarify fallback text-agenda instructions and show friendly mapping errors with collapsed details
- [x] All 143 tests passed (139 existing + 4 missing-date/edit regressions); preview build OK; no real-backend import checks
- Deterministic Excel parsing/refineDraft, snapshots and briefing prompts are out of scope.

## Current: honest-app cleanup only
- [x] Real current-event Talent and AV summaries; remove Activity navigation and redirect its old address
- [x] Remove invented run-of-show notes and footer links; honest early-access pricing and sample resource wording
- [x] All 139 tests (129 existing + 10 summary tests); read-only 390/1280 signed-out/owner checklist passed with event writes blocked
- Browser checked current sample Talent and empty AV; populated AV and edited/saved rosters covered by invented pure tests, not browser. The same browser script needed retries for heading timing/selectors; no extra exploratory pass.
- Overview, Events, import/export, parts, AI prompts, auth and solutions remain untouched.

## Current: real saved Events page only
- [x] Saved list, current event state, Open/Duplicate/owner-confirmed Delete, signed-out/empty/error states
- [x] 129 tests (111 existing + 18 new), all persistence tests mocked; Open-before-navigation and owner confirmation verified
- [x] One read-only browser pass at 390/1280 signed out and owner; no overflow, page errors or event writes. Owner list was empty, so populated/Open browser verification unavailable; mocked action tests passed.
- Talent/AV/Activity, Overview, import, exports, parts and AI prompts are out of scope.

## Current: 2b-3 review fixes only
- [x] Hosts local typing draft and blur cleanup, with keystroke regression
- [x] Excel separate Part column and title roundtrip; remove duplicate Word agenda table
- [x] All 56 tests and read-only browser checks at 390/1280; no event writes or step 3 work

## Current: four-item follow-up only
- [x] Clear signup outcome message, import formats hint, singular Generate brief label
- [x] Read-only owner session checks at 390px and 1280px; no event writes or Save clicks
- [x] Existing 25 tests; changes ready for commit

## Current: remaining Step 2.3 only
- [ ] Shared empty states: run-of-show, briefings, Smart Review, readiness, import
- [ ] Empty and populated browser checks at 390px and 1280px; existing 25 tests
- [x] Signed-in My events empty-state check through owner self session at both widths
- Steps 2.4, 2.5 and Checkpoint B are out of scope.

## Current small UI job
- [x] Sample button resets to untouched sample and opens run-of-show
- [x] My events uses shared empty state and existing save action
- [x] Empty conflicts wording; no invented check timestamp
- [x] All 25 existing tests; signed-out sample reset and empty conflicts at 390px and 1280px
- [x] Signed-in My events browser check — owner self session passed at both widths

## Current: UI step 1 only
- [x] Device-specific navigation and real account controls
- [x] Remove search and notification dot; unify New event label
- [x] Verify phone and tablet navigation and signed-out sample
- [ ] Normal signed-in account check — temporary signup requires email confirmation; no password credentials available

## Verification follow-up (user-ordered; report after each step)
- [x] 1. Anonymized public pages — fictional sample summit on home page, Demo and all default pages; no real DIA names
- [ ] 2. Persistence — waiting for user OK on the proposed storage approach
- [ ] 3. Trust fixes — import accepts missing/partial dates; AI run sheet keeps parallel rows and labels suggestions; Readiness treats "not specified" as unknown, confidence shown separately
- [ ] 4. Placeholder rooms — label in every row, undo, rename screen
- [ ] Then stop and report

## Later (user decides order)
- Rooms and tracks on the import review screen
- Room and AV editing in the event builder
- Excel export of the track layout
- Live Event screen
- Budget summary (deferred)
- Dashboard / Events / Talent & AV / Activity: connect to the real event or label as examples
- [x] UI step 2.1 shared blocks + 2.2 titles/wording/one primary action (2.3–2.5 wait for approval)

## Current: step 2b (parts on screen)
- [x] 2b-1 fixture swap, part links on sessions/breaks, sync tests, AI Part: note
- [x] 2b-2 setup page parts UI; 47 tests and signed-out/owner in-memory browser checks at 390/1280 passed
- [x] 2b-3 setup review fixes, run-of-show groups/phone list, export/briefing labels; 54 tests and 390/1280 signed-out/owner read-only checks passed
- Step 3 conflicts/per-part readiness remains out of scope.

## Current: step 4 (Excel master-sheet import)
- [x] Job A plain-code agenda reader, invented 28-sheet fixture, tests, sheet limit lifted (66 tests; 390/1280 upload check)
- [x] Job B parser review fixes, single editable draft/reducer, review UI and sheet opt-in
- [x] Job B tests (79) and 390/1280 signed-out/owner in-memory browser checks; no event saves
- [x] Job C: deterministic editable part proposals, row Part selectors and non-blocking import warnings; 111 tests (91 existing + 20 new), snapshots/prompts unchanged
- [x] Job C: invented 28-sheet upload at 390/1280 signed out and owner; ceremony mismatch, move/rename/kind/accept/delete, Go to row and in-memory creation verified; no saves, writes, overflow or page errors
- Step 3 cross-part operational conflicts/readiness and Events/Talent/AV/Activity remain out of scope.

## App shell consistency
- [x] Job 1: New event (/app/new) and Import (/app/import) inside app shell; /generate and /import redirect; shared AppTopbar
- [x] Job 2: real Overview + wired exports; 91 tests (81 existing + 10 new), signed-out/owner 390/1280 sample/imported/empty checks, no saves
- [x] Job 2: read-only parts summaries, setup preservation, Excel/Word downloads and Print handler verified; Word used an in-memory invented run sheet (no AI generation)
- [x] Talent/AV use the current event; fake Activity removed in the honest-app cleanup

- [x] AI-mapped breaks keep their day (required + retry + missing-day warning; breaks-only-day warning)
- [x] Setup speaker/moderator picker: assigned chips + searchable Assign dropdown
- [x] Job B: AI results saved with the event (events.ai_results), schedule hash, Out of date badges; signed-in save/reopen not browser-checked
- [x] Private speaker pages: speaker_submissions table, private file stores, /speaker/<token> page, Talent page completion, copy/regenerate link and deadlines; 17 new tests; 390/1280 browser check of the public page with invented data (removed after)
- [ ] Speaker pages, signed in: Talent page controls (create/copy/regenerate/deadline, view files) not browser-checked; files are not removed from storage when an event is deleted

## API readiness (from the plan)
- [x] Job 1: access helper closed to signed-out visitors; "last updated" helper lookup path pinned; no table, field or rule changes. Signed-in load/save/duplicate not browser-checked (no test account)
- [x] Job 2: id rule recorded in AGENTS.md; 7 id stability tests (v1 upgrade, v2, imported multi-part, duplicate, duplicate-id report)
- Later, only when the API is built: Job 3 read shape, Job 4 time zone, the API itself
