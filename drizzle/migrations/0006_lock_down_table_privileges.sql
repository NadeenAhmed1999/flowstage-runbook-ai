-- 1. Signed-out visitors get no table privileges at all.
REVOKE ALL ON public.events, public.event_collaborators, public.speaker_submissions FROM anon;

-- 2. Signed-in users never need these.
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.events, public.event_collaborators, public.speaker_submissions FROM authenticated;

-- 3. speaker_submissions: back to exactly what migration 0004 intended.
REVOKE ALL ON public.speaker_submissions FROM authenticated;
GRANT SELECT, DELETE ON public.speaker_submissions TO authenticated;
GRANT INSERT (event_id, person_id, deadline) ON public.speaker_submissions TO authenticated;
GRANT UPDATE (deadline) ON public.speaker_submissions TO authenticated;
GRANT ALL ON public.speaker_submissions TO service_role;

-- 4. Future tables in public are not open to signed-out visitors by default.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
