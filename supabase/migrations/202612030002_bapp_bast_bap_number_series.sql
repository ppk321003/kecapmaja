CREATE TABLE IF NOT EXISTS public.edokumen_bapp_bast_bap_number_series (
  document_type text NOT NULL CHECK (document_type IN ('BAPP', 'BAST', 'BAP')),
  year integer NOT NULL,
  last_serial integer NOT NULL CHECK (last_serial > 0),
  PRIMARY KEY (document_type, year)
);

ALTER TABLE public.edokumen_bapp_bast_bap_number_series ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.edokumen_bapp_bast_bap_number_series FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.edokumen_bapp_bast_bap_number_series TO service_role;

CREATE OR REPLACE FUNCTION public.edokumen_bapp_bast_bap_reserve_number(
  p_document_type text,
  p_year integer,
  p_minimum_next_serial integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  next_serial integer;
BEGIN
  IF p_document_type IS NULL
    OR p_document_type NOT IN ('BAPP', 'BAST', 'BAP')
    OR p_year < 1900
    OR p_year > 9999
    OR p_minimum_next_serial < 1 THEN
    RAISE EXCEPTION 'Invalid BAPP/BAST/BAP number reservation request';
  END IF;

  PERFORM pg_advisory_xact_lock(
    p_year,
    hashtext('e-dokumen:bapp-bast-bap:' || p_document_type)
  );

  INSERT INTO public.edokumen_bapp_bast_bap_number_series (
    document_type,
    year,
    last_serial
  )
  VALUES (
    p_document_type,
    p_year,
    p_minimum_next_serial
  )
  ON CONFLICT (document_type, year)
  DO UPDATE SET last_serial = GREATEST(
    public.edokumen_bapp_bast_bap_number_series.last_serial + 1,
    EXCLUDED.last_serial
  )
  RETURNING last_serial INTO next_serial;

  RETURN next_serial;
END;
$$;

REVOKE ALL ON FUNCTION public.edokumen_bapp_bast_bap_reserve_number(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.edokumen_bapp_bast_bap_reserve_number(text, integer, integer) TO service_role;
