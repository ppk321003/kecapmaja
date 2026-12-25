CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
DECLARE
  existing_job_id bigint;
BEGIN
  SELECT jobid INTO existing_job_id
  FROM cron.job
  WHERE jobname = 'prune-ai-chat-activity'
  LIMIT 1;

  IF existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'prune-ai-chat-activity',
    '*/15 * * * *',
    $job$DELETE FROM public.ai_chat_activity WHERE requested_at < now() - interval '1 day'$job$
  );
END;
$$;
