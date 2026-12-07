-- A simpler pipeline: Prospek → Dihubungi → Dibalas → Deal (or Gagal).
-- Proposal and Negosiasi fold into 'replied'; most moves happen on their
-- own (a sent job or pitch → contacted, a replied pitch → replied), so only
-- the outcome is left to a person. Idempotent.

ALTER TABLE public.sales_deals DROP CONSTRAINT IF EXISTS sales_deals_stage_check;
UPDATE public.sales_deals SET stage = 'replied'
  WHERE stage IN ('proposal', 'negotiation');
ALTER TABLE public.sales_deals ADD CONSTRAINT sales_deals_stage_check
  CHECK (stage IN ('prospect', 'contacted', 'replied', 'won', 'lost'));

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
  -- Its deal, made once.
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
      SET stage = CASE WHEN NEW.stage = 'replied' THEN 'replied'
        ELSE 'contacted' END
      WHERE id = NEW.deal_id
        AND stage IN ('prospect', 'contacted')
        AND NOT (NEW.stage = 'sent' AND stage = 'contacted');
  END IF;
  RETURN NEW;
END $$;

NOTIFY pgrst, 'reload schema';
