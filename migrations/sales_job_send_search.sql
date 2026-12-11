-- Sales → Jobs asks Mikel (Hermes webhooks job-send, job-search) directly:
-- "Setujui & kirim" sends that job now (send_requested_at until he reports
-- sent / failed), "Cari job" has him look for new ones (a row here until
-- he reports back with sales_job_search_done). Idempotent.

ALTER TABLE public.sales_jobs
  ADD COLUMN IF NOT EXISTS send_requested_at timestamptz;

-- Leaving "approved" (sent, failed, back to new …) ends the wait.
CREATE OR REPLACE FUNCTION public.sales_job_send_done()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'approved' THEN
    NEW.send_requested_at := NULL;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sales_job_send_done ON public.sales_jobs;
CREATE TRIGGER sales_job_send_done BEFORE UPDATE OF status ON public.sales_jobs
  FOR EACH ROW EXECUTE FUNCTION public.sales_job_send_done();

CREATE TABLE IF NOT EXISTS public.sales_job_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
    DEFAULT auth.uid(),
  requested_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  found integer,
  note text
);
CREATE INDEX IF NOT EXISTS sales_job_searches_requested_idx
  ON public.sales_job_searches (requested_at DESC);

ALTER TABLE public.sales_job_searches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Sales job searches" ON public.sales_job_searches;
CREATE POLICY "Sales job searches" ON public.sales_job_searches
  FOR ALL TO authenticated
  USING (public.can_use_leads()) WITH CHECK (public.can_use_leads());

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.sales_job_searches;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

NOTIFY pgrst, 'reload schema';
