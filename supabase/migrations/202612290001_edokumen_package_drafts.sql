CREATE TABLE IF NOT EXISTS public.edokumen_package_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  satker_id text NOT NULL,
  owner_username text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitting', 'partial', 'completed')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(payload) = 'object'),
  result_refs jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(result_refs) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS edokumen_package_drafts_satker_updated_idx
  ON public.edokumen_package_drafts (satker_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS edokumen_package_drafts_owner_updated_idx
  ON public.edokumen_package_drafts (satker_id, owner_username, updated_at DESC);

ALTER TABLE public.edokumen_package_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.edokumen_package_drafts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.edokumen_package_drafts TO service_role;
