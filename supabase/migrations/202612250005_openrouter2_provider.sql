ALTER TABLE public.ai_provider_usage
  DROP CONSTRAINT IF EXISTS ai_provider_usage_provider_check;

ALTER TABLE public.ai_provider_usage
  ADD CONSTRAINT ai_provider_usage_provider_check
  CHECK (provider IN ('openrouter', 'openrouter2', 'cloudflare', 'gemini', 'sambanova', 'groq', 'kilo', 'anyapi', 'nvidia', 'bytez'));

CREATE OR REPLACE FUNCTION public.ai_provider_next_rotation(p_provider_count integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_provider_count IS NULL OR p_provider_count < 1 OR p_provider_count > 8 THEN
    RAISE EXCEPTION 'Invalid provider count';
  END IF;

  RETURN mod(nextval('public.ai_provider_rotation_seq') - 1, p_provider_count)::integer;
END;
$$;

REVOKE ALL ON FUNCTION public.ai_provider_next_rotation(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_provider_next_rotation(integer) TO service_role;
