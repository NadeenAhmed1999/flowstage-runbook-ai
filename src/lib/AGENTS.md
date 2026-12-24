# src/lib notes

- Private speaker pages: every public read/write goes through `resolveByToken` in speaker-portal (store injected, server-only Cloud store in speaker-portal.server); the page gets only `toPageView` fields. Why: one link can never reach another speaker's data, the schedule, ids or tokens.
- Submissions live in `speaker_submissions` keyed by event_id + Person id; the events table and event JSON are untouched. Tokens are made only by the database (insert default, `regenerate_speaker_link`); organisers may update only `deadline`. Why: tokens are never client-chosen and speaker content is never overwritten by organisers.
- A link works only while that Person is a Speaker in the saved event (talentSummary on the saved row). Completion, deadline (date, open until it has ended everywhere) and file limits are pure rules in speaker-page, shared by client and server.
- Speaker files sit in private buckets with no storage policies; only server code signs short-lived links and upload tickets.
