-- Realtime for Sales, so a job, deal or pitch Mikel adds or changes over
-- MCP (or a teammate edits) shows up on the open page without a reload.
-- RLS still applies to what each listener receives. Idempotent.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sales_jobs', 'sales_deals', 'sales_pitches'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
        AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
