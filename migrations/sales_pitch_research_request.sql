-- Outreach's "Riset pakai Mikel": the app asks Mikel (Hermes webhook) to
-- research a pitch and stamps research_requested_at; the app shows him
-- working until new research lands. Any change to research (Mikel's
-- sales_update_pitch) clears the stamp. Idempotent.
ALTER TABLE public.sales_pitches
  ADD COLUMN IF NOT EXISTS research_requested_at timestamptz;

CREATE OR REPLACE FUNCTION public.sales_pitch_research_done()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.research IS DISTINCT FROM OLD.research THEN
    NEW.research_requested_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sales_pitch_research_done ON public.sales_pitches;
CREATE TRIGGER sales_pitch_research_done
  BEFORE UPDATE OF research ON public.sales_pitches
  FOR EACH ROW EXECUTE FUNCTION public.sales_pitch_research_done();

NOTIFY pgrst, 'reload schema';
