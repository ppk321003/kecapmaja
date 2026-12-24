CREATE SEQUENCE IF NOT EXISTS public.ai_provider_rotation_seq;

REVOKE ALL ON SEQUENCE public.ai_provider_rotation_seq FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.ai_provider_next_rotation(p_provider_count integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_provider_count IS NULL OR p_provider_count < 1 OR p_provider_count > 4 THEN
    RAISE EXCEPTION 'Invalid provider count';
  END IF;

  RETURN mod(nextval('public.ai_provider_rotation_seq') - 1, p_provider_count)::integer;
END;
$$;

REVOKE ALL ON FUNCTION public.ai_provider_next_rotation(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_provider_next_rotation(integer) TO service_role;
