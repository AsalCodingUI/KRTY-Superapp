-- A job's listing as posted (Mikel copies it word for word), shown beside
-- his summary in Sales → Jobs, as the 360 review shows what reviewers wrote
-- beside the AI's summary. Idempotent.
ALTER TABLE public.sales_jobs
  ADD COLUMN IF NOT EXISTS original_text text
    CHECK (length(original_text) <= 20000);

NOTIFY pgrst, 'reload schema';
