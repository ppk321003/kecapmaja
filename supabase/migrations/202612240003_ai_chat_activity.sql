CREATE TABLE IF NOT EXISTS public.ai_chat_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL CHECK (length(trim(username)) > 0),
  requested_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_chat_activity_requested_at_idx
  ON public.ai_chat_activity (requested_at DESC);

ALTER TABLE public.ai_chat_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_chat_activity FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_chat_activity TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM cron.job
    WHERE jobname = 'prune-ai-chat-activity'
  ) THEN
    PERFORM cron.schedule(
      'prune-ai-chat-activity',
      '*/15 * * * *',
      $job$DELETE FROM public.ai_chat_activity WHERE requested_at < now() - interval '3 days'$job$
    );
  END IF;
END;
$$;
