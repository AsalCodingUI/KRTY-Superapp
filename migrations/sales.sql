-- Sales: the pipeline (deals from first contact to won or lost) and the
-- jobs Mikel (Hermes) finds on Dribbble and Behance, each with a summary and
-- a draft reply. A person reads the draft, edits it and approves it; Mikel
-- sends the approved ones (ego-browser) and marks them sent. A sent job
-- becomes a deal in "Dihubungi". PMs and stakeholders (can_use_leads(), the
-- Leads audience); Mikel works through /api/mcp with a stakeholder's write
-- token, so the same policies apply. Idempotent.

CREATE TABLE IF NOT EXISTS public.sales_deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  company text CHECK (length(company) <= 120),
  contact_name text CHECK (length(contact_name) <= 120),
  source text NOT NULL DEFAULT 'other' CHECK (source IN
    ('dribbble', 'behance', 'email', 'referral', 'website', 'other')),
  stage text NOT NULL DEFAULT 'prospect' CHECK (stage IN
    ('prospect', 'contacted', 'proposal', 'negotiation', 'won', 'lost')),
  value numeric(14, 2) CHECK (value >= 0),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  url text CHECK (length(url) <= 500),
  notes text CHECK (length(notes) <= 4000),
  -- When to follow up next (D+3 / D+10 in Mikel's playbook).
  next_step_at date,
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL
    DEFAULT auth.uid(),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
    DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sales_deals_stage_idx
  ON public.sales_deals (stage, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.sales_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source IN ('dribbble', 'behance', 'other')),
  -- A job posting, a message in the inbox, or a follow-up on either.
  kind text NOT NULL DEFAULT 'job' CHECK (kind IN
    ('job', 'message', 'follow_up')),
  -- The site's own id (job or thread), so the same one isn't added twice.
  external_id text CHECK (length(external_id) <= 200),
  url text CHECK (length(url) <= 500),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  client_name text CHECK (length(client_name) <= 120),
  budget text CHECK (length(budget) <= 120),
  posted_at timestamptz,
  -- Mikel's read of it (Markdown): facts, inferences, unknowns.
  summary text CHECK (length(summary) <= 8000),
  fit text CHECK (fit IN ('high', 'medium', 'low')),
  -- The reply to send; people edit it before approving.
  draft text CHECK (length(draft) <= 8000),
  -- new → approved (waiting for Mikel) → sent | failed; or skipped.
  status text NOT NULL DEFAULT 'new' CHECK (status IN
    ('new', 'approved', 'sent', 'skipped', 'failed')),
  -- Why it failed or was skipped.
  status_note text CHECK (length(status_note) <= 1000),
  found_by text NOT NULL DEFAULT 'Mikel' CHECK (length(found_by) <= 60),
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  sent_at timestamptz,
  deal_id uuid REFERENCES public.sales_deals(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);

CREATE INDEX IF NOT EXISTS sales_jobs_status_idx
  ON public.sales_jobs (status, created_at DESC);

ALTER TABLE public.sales_deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Sales deals" ON public.sales_deals;
CREATE POLICY "Sales deals" ON public.sales_deals
  FOR ALL TO authenticated
  USING (public.can_use_leads()) WITH CHECK (public.can_use_leads());

DROP POLICY IF EXISTS "Sales jobs" ON public.sales_jobs;
CREATE POLICY "Sales jobs" ON public.sales_jobs
  FOR ALL TO authenticated
  USING (public.can_use_leads()) WITH CHECK (public.can_use_leads());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales_deals TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales_jobs TO authenticated;

CREATE OR REPLACE FUNCTION public.touch_sales_deals()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sales_deals_touch ON public.sales_deals;
CREATE TRIGGER sales_deals_touch BEFORE UPDATE ON public.sales_deals
  FOR EACH ROW EXECUTE FUNCTION touch_sales_deals();

-- Who approved and when; when it was sent. A job sent with no deal yet
-- becomes one in "Dihubungi" (the pipeline starts where the reply went out).
CREATE OR REPLACE FUNCTION public.sales_job_status()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  new_deal uuid;
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'approved' THEN
      NEW.approved_by := coalesce(auth.uid(), NEW.approved_by);
      NEW.approved_at := now();
    ELSIF NEW.status = 'new' THEN
      NEW.approved_by := NULL;
      NEW.approved_at := NULL;
    END IF;
    IF NEW.status = 'sent' THEN
      NEW.sent_at := coalesce(NEW.sent_at, now());
      IF NEW.deal_id IS NULL THEN
        INSERT INTO public.sales_deals (title, company, source, stage, url,
          owner_id, created_by)
        VALUES (
          left(NEW.title, 160),
          NEW.client_name,
          CASE WHEN NEW.source IN ('dribbble', 'behance') THEN NEW.source
            ELSE 'other' END,
          'contacted',
          NEW.url,
          NEW.approved_by,
          NEW.approved_by
        )
        RETURNING id INTO new_deal;
        NEW.deal_id := new_deal;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sales_jobs_status ON public.sales_jobs;
CREATE TRIGGER sales_jobs_status BEFORE INSERT OR UPDATE ON public.sales_jobs
  FOR EACH ROW EXECUTE FUNCTION sales_job_status();

NOTIFY pgrst, 'reload schema';
