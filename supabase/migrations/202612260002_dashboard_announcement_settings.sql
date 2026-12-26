CREATE TABLE IF NOT EXISTS public.dashboard_announcement_settings (
  id text PRIMARY KEY DEFAULT 'global' CHECK (id = 'global'),
  color_scheme text NOT NULL DEFAULT 'theme'
    CHECK (color_scheme IN ('theme', 'yellow', 'red'))
);

INSERT INTO public.dashboard_announcement_settings (id, color_scheme)
VALUES ('global', 'theme')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.dashboard_announcement_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dashboard_announcement_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.dashboard_announcement_settings TO service_role;
