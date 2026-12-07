-- Outreach pitches live in the pipeline from the start: a new pitch is a
-- deal in Prospek with source 'outreach' (the card's badge tells it from a
-- Dribbble / Behance one); sent moves it to Dihubungi, replied to Proposal.
-- Replaces sales_pitch_stage() from sales_pitches.sql. Idempotent.

ALTER TABLE public.sales_deals DROP CONSTRAINT IF EXISTS sales_deals_source_check;
ALTER TABLE public.sales_deals ADD CONSTRAINT sales_deals_source_check
  CHECK (source IN ('dribbble', 'behance', 'outreach', 'email', 'referral',
    'website', 'other'));

CREATE OR REPLACE FUNCTION public.sales_pitch_stage()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  new_deal uuid;
BEGIN
  NEW.updated_at := now();
  IF NEW.preview_url IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.preview_url IS NULL)
     AND NEW.stage IN ('found', 'redesign') THEN
    NEW.stage := 'live';
  END IF;
  IF NEW.stage IN ('sent', 'replied')
     AND (TG_OP = 'INSERT' OR OLD.stage NOT IN ('sent', 'replied')) THEN
    NEW.sent_at := coalesce(NEW.sent_at, now());
  END IF;
  -- Its deal, made once (also for a pitch made before this migration).
  IF NEW.deal_id IS NULL THEN
    INSERT INTO public.sales_deals (title, company, source, stage, url)
    VALUES (left(NEW.company, 160), NEW.company, 'outreach', 'prospect',
      NEW.website_url)
    RETURNING id INTO new_deal;
    NEW.deal_id := new_deal;
  ELSIF TG_OP = 'UPDATE' AND NEW.company IS DISTINCT FROM OLD.company THEN
    UPDATE public.sales_deals SET title = left(NEW.company, 160),
      company = NEW.company WHERE id = NEW.deal_id;
  END IF;
  -- The deal follows the pitch forward, never back.
  IF NEW.stage IN ('sent', 'replied') AND (TG_OP = 'INSERT'
     OR OLD.stage IS DISTINCT FROM NEW.stage) THEN
    UPDATE public.sales_deals
      SET stage = CASE WHEN NEW.stage = 'replied' THEN 'proposal'
        ELSE 'contacted' END
      WHERE id = NEW.deal_id
        AND stage IN ('prospect', 'contacted')
        AND NOT (NEW.stage = 'sent' AND stage = 'contacted');
  END IF;
  RETURN NEW;
END $$;

-- A deleted pitch takes its deal along while that is still a prospect.
CREATE OR REPLACE FUNCTION public.sales_pitch_deleted()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM public.sales_deals WHERE id = OLD.deal_id AND stage = 'prospect';
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS sales_pitches_deleted ON public.sales_pitches;
CREATE TRIGGER sales_pitches_deleted AFTER DELETE ON public.sales_pitches
  FOR EACH ROW EXECUTE FUNCTION sales_pitch_deleted();

-- Pitches made before this get their deal now (the trigger above).
UPDATE public.sales_pitches SET updated_at = now() WHERE deal_id IS NULL;

NOTIFY pgrst, 'reload schema';
