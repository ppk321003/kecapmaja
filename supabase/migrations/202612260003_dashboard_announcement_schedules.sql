ALTER TABLE public.dashboard_announcements
  ADD COLUMN IF NOT EXISTS activation_mode text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS activation_day_of_month smallint,
  ADD COLUMN IF NOT EXISTS activation_start_date date,
  ADD COLUMN IF NOT EXISTS activation_end_date date;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'dashboard_announcements_activation_valid_check'
      AND conrelid = 'public.dashboard_announcements'::regclass
  ) THEN
    ALTER TABLE public.dashboard_announcements
      ADD CONSTRAINT dashboard_announcements_activation_valid_check CHECK (
        (
          activation_mode = 'manual'
          AND activation_day_of_month IS NULL
          AND activation_start_date IS NULL
          AND activation_end_date IS NULL
        )
        OR (
          activation_mode = 'monthly_day'
          AND activation_day_of_month BETWEEN 1 AND 31
          AND activation_start_date IS NULL
          AND activation_end_date IS NULL
        )
        OR (
          activation_mode = 'date_range'
          AND activation_day_of_month IS NULL
          AND activation_start_date IS NOT NULL
          AND activation_end_date IS NOT NULL
          AND activation_start_date <= activation_end_date
        )
      );
  END IF;
END;
$$;
