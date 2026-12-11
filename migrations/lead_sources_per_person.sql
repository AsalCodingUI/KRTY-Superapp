-- Leads: each person their own list of sites (order, duplicates and all),
-- not one list for the studio. The rows so far stay with the person who
-- set them up (their ids, so that Mac keeps its "Selalu aktif" choices);
-- everyone else with Leads gets a copy to start from. A new person's empty
-- list gets the default sites from the app (data.ts). Idempotent.

ALTER TABLE public.lead_sources
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE;

DO $$
DECLARE
  -- Ahmad Fauzi: set the current list up.
  keeper uuid := '61bb063e-02c6-4d08-b8b5-62fe49857076';
BEGIN
  IF EXISTS (SELECT 1 FROM public.lead_sources WHERE owner_id IS NULL) THEN
    INSERT INTO public.lead_sources (name, url, position, created_by, created_at, owner_id)
    SELECT l.name, l.url, l.position, l.created_by, l.created_at, p.id
    FROM public.lead_sources l
    CROSS JOIN public.profiles p
    WHERE l.owner_id IS NULL
      AND p.id <> keeper
      AND (p.role = 'stakeholder' OR p.job_title = 'Project Manager');
    UPDATE public.lead_sources SET owner_id = keeper WHERE owner_id IS NULL;
  END IF;
END $$;

ALTER TABLE public.lead_sources ALTER COLUMN owner_id SET DEFAULT auth.uid();
ALTER TABLE public.lead_sources ALTER COLUMN owner_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS lead_sources_owner_position_idx
  ON public.lead_sources (owner_id, position);

DROP POLICY IF EXISTS "Lead sources read" ON public.lead_sources;
CREATE POLICY "Lead sources read" ON public.lead_sources
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() AND public.can_use_leads());

DROP POLICY IF EXISTS "Lead sources insert" ON public.lead_sources;
CREATE POLICY "Lead sources insert" ON public.lead_sources
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND public.can_use_leads());

DROP POLICY IF EXISTS "Lead sources update" ON public.lead_sources;
CREATE POLICY "Lead sources update" ON public.lead_sources
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() AND public.can_use_leads())
  WITH CHECK (owner_id = auth.uid() AND public.can_use_leads());

DROP POLICY IF EXISTS "Lead sources delete" ON public.lead_sources;
CREATE POLICY "Lead sources delete" ON public.lead_sources
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid() AND public.can_use_leads());

NOTIFY pgrst, 'reload schema';
