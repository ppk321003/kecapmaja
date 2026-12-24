CREATE TABLE IF NOT EXISTS public.ai_provider_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (provider IN ('openrouter', 'cloudflare', 'gemini', 'sambanova')),
  model text NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  succeeded boolean NOT NULL,
  http_status integer,
  latency_ms integer NOT NULL CHECK (latency_ms >= 0),
  input_tokens integer,
  output_tokens integer,
  total_tokens integer,
  error_category text,
  reported_limit_requests integer,
  reported_remaining_requests integer,
  reported_reset_requests_seconds integer,
  reported_limit_requests_day integer,
  reported_remaining_requests_day integer,
  reported_reset_requests_day_seconds integer
);

CREATE INDEX IF NOT EXISTS ai_provider_usage_requested_at_idx
  ON public.ai_provider_usage (requested_at DESC);

CREATE INDEX IF NOT EXISTS ai_provider_usage_provider_requested_at_idx
  ON public.ai_provider_usage (provider, requested_at DESC);

ALTER TABLE public.ai_provider_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_provider_usage FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_provider_usage TO service_role;

CREATE TABLE IF NOT EXISTS public.ai_monitoring_auth_attempts (
  subject_hash text NOT NULL,
  ip_hash text NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_monitoring_auth_subject_time_idx
  ON public.ai_monitoring_auth_attempts (subject_hash, attempted_at DESC);

CREATE INDEX IF NOT EXISTS ai_monitoring_auth_ip_time_idx
  ON public.ai_monitoring_auth_attempts (ip_hash, attempted_at DESC);

ALTER TABLE public.ai_monitoring_auth_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_monitoring_auth_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_monitoring_auth_attempts TO service_role;

CREATE OR REPLACE FUNCTION public.ai_monitoring_check_auth_rate_limit(
  p_subject_hash text,
  p_ip_hash text,
  p_record_attempt boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  subject_lock bigint;
  ip_lock bigint;
  subject_attempts integer;
  ip_attempts integer;
BEGIN
  IF p_subject_hash IS NULL OR p_subject_hash = '' OR p_ip_hash IS NULL OR p_ip_hash = '' THEN
    RETURN false;
  END IF;

  subject_lock := hashtextextended('subject:' || p_subject_hash, 0);
  ip_lock := hashtextextended('ip:' || p_ip_hash, 0);

  IF subject_lock < ip_lock THEN
    PERFORM pg_advisory_xact_lock(subject_lock);
    PERFORM pg_advisory_xact_lock(ip_lock);
  ELSE
    PERFORM pg_advisory_xact_lock(ip_lock);
    PERFORM pg_advisory_xact_lock(subject_lock);
  END IF;

  DELETE FROM public.ai_monitoring_auth_attempts
  WHERE attempted_at < now() - interval '1 day';

  SELECT count(*) INTO subject_attempts
  FROM public.ai_monitoring_auth_attempts
  WHERE subject_hash = p_subject_hash
    AND attempted_at > now() - interval '15 minutes';

  SELECT count(*) INTO ip_attempts
  FROM public.ai_monitoring_auth_attempts
  WHERE ip_hash = p_ip_hash
    AND attempted_at > now() - interval '1 hour';

  IF subject_attempts >= 5 OR ip_attempts >= 30 THEN
    RETURN false;
  END IF;

  IF p_record_attempt THEN
    INSERT INTO public.ai_monitoring_auth_attempts (subject_hash, ip_hash)
    VALUES (p_subject_hash, p_ip_hash);
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.ai_monitoring_check_auth_rate_limit(text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_monitoring_check_auth_rate_limit(text, text, boolean) TO service_role;
