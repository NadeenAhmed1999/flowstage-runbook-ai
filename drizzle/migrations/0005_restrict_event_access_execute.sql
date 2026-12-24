REVOKE EXECUTE ON FUNCTION public.event_access(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.event_access(uuid, uuid) TO authenticated, service_role;
ALTER FUNCTION public.touch_updated_at() SET search_path = public;