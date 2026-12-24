CREATE TABLE public.speaker_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  person_id text NOT NULL,
  token text NOT NULL UNIQUE DEFAULT (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  deadline date,
  bio text NOT NULL DEFAULT '',
  session_title text NOT NULL DEFAULT '',
  session_abstract text NOT NULL DEFAULT '',
  travel_details text NOT NULL DEFAULT '',
  dietary_needs text NOT NULL DEFAULT '',
  headshot_path text,
  slides_path text,
  slides_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT speaker_submissions_event_person_key UNIQUE (event_id, person_id),
  CONSTRAINT speaker_submissions_token_length CHECK (length(token) >= 40)
);

GRANT SELECT, DELETE ON public.speaker_submissions TO authenticated;
GRANT INSERT (event_id, person_id, deadline) ON public.speaker_submissions TO authenticated;
GRANT UPDATE (deadline) ON public.speaker_submissions TO authenticated;
GRANT ALL ON public.speaker_submissions TO service_role;

ALTER TABLE public.speaker_submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners and editors read speaker submissions" ON public.speaker_submissions
  FOR SELECT TO authenticated
  USING (public.event_access(event_id, (select auth.uid())) IN ('owner', 'editor'));
CREATE POLICY "Owners and editors add speaker submissions" ON public.speaker_submissions
  FOR INSERT TO authenticated
  WITH CHECK (public.event_access(event_id, (select auth.uid())) IN ('owner', 'editor'));
CREATE POLICY "Owners and editors update speaker submissions" ON public.speaker_submissions
  FOR UPDATE TO authenticated
  USING (public.event_access(event_id, (select auth.uid())) IN ('owner', 'editor'))
  WITH CHECK (public.event_access(event_id, (select auth.uid())) IN ('owner', 'editor'));
CREATE POLICY "Owners and editors delete speaker submissions" ON public.speaker_submissions
  FOR DELETE TO authenticated
  USING (public.event_access(event_id, (select auth.uid())) IN ('owner', 'editor'));

CREATE TRIGGER speaker_submissions_touch_updated_at
  BEFORE UPDATE ON public.speaker_submissions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.regenerate_speaker_link(_submission_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _event uuid;
  _token text;
BEGIN
  SELECT event_id INTO _event FROM public.speaker_submissions WHERE id = _submission_id;
  IF _event IS NULL OR auth.uid() IS NULL
     OR public.event_access(_event, auth.uid()) IS NULL
     OR public.event_access(_event, auth.uid()) NOT IN ('owner', 'editor') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  _token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  UPDATE public.speaker_submissions SET token = _token WHERE id = _submission_id;
  RETURN _token;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.regenerate_speaker_link(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.regenerate_speaker_link(uuid) TO authenticated, service_role;