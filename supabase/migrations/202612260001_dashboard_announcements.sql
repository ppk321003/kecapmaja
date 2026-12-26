CREATE TABLE IF NOT EXISTS public.dashboard_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL CHECK (length(trim(message)) > 0 AND length(message) <= 500),
  icon_key text NOT NULL DEFAULT 'info'
    CHECK (icon_key IN ('info', 'megaphone', 'bell', 'alert', 'calendar', 'sparkles', 'check')),
  is_active boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS dashboard_announcements_active_order_idx
  ON public.dashboard_announcements (is_active, sort_order, created_at);

CREATE OR REPLACE FUNCTION public.set_dashboard_announcements_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS dashboard_announcements_set_updated_at ON public.dashboard_announcements;

CREATE TRIGGER dashboard_announcements_set_updated_at
BEFORE UPDATE ON public.dashboard_announcements
FOR EACH ROW
EXECUTE FUNCTION public.set_dashboard_announcements_updated_at();

ALTER TABLE public.dashboard_announcements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dashboard_announcements FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.dashboard_announcements TO service_role;
