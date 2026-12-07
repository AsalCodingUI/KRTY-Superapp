-- Sales → Outreach: the manual pitch. Someone finds a website that could be
-- better, redesigns it and pushes it to GitHub; an agent deploys it to the
-- studio's hosting (Niagahoster) and records where it runs. The prospect
-- gets a short public link (client.kretyastudio.com/<slug>, the app's
-- /o/<slug>) in an email written from the base template. PMs and
-- stakeholders (can_use_leads()); the public page reads through the server
-- (service key) only a pitch that is live. Idempotent.

CREATE TABLE IF NOT EXISTS public.sales_pitches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company text NOT NULL CHECK (length(btrim(company)) BETWEEN 1 AND 120),
  -- Their site as it is now.
  website_url text CHECK (length(website_url) <= 500),
  contact_email text CHECK (length(contact_email) <= 200),
  -- The public link's last part: client.kretyastudio.com/<slug>.
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$'
    AND length(slug) >= 2),
  repo_url text CHECK (length(repo_url) <= 500),
  -- Where the redesign runs (Niagahoster); the public link shows it.
  preview_url text CHECK (preview_url IS NULL OR preview_url ~* '^https://'),
  -- found → redesign → live → sent → replied (or closed).
  stage text NOT NULL DEFAULT 'found' CHECK (stage IN
    ('found', 'redesign', 'live', 'sent', 'replied', 'closed')),
  email_subject text CHECK (length(email_subject) <= 300),
  email_body text CHECK (length(email_body) <= 8000),
  notes text CHECK (length(notes) <= 4000),
  views integer NOT NULL DEFAULT 0,
  last_viewed_at timestamptz,
  sent_at timestamptz,
  deal_id uuid REFERENCES public.sales_deals(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
    DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sales_pitches_stage_idx
  ON public.sales_pitches (stage, updated_at DESC);

-- The email every pitch starts from ({company}, {website}, {link}).
CREATE TABLE IF NOT EXISTS public.sales_templates (
  key text PRIMARY KEY CHECK (key ~ '^[a-z_]{1,40}$'),
  subject text NOT NULL CHECK (length(subject) <= 300),
  body text NOT NULL CHECK (length(body) <= 8000),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sales_pitches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Sales pitches" ON public.sales_pitches;
CREATE POLICY "Sales pitches" ON public.sales_pitches
  FOR ALL TO authenticated
  USING (public.can_use_leads()) WITH CHECK (public.can_use_leads());

DROP POLICY IF EXISTS "Sales templates" ON public.sales_templates;
CREATE POLICY "Sales templates" ON public.sales_templates
  FOR ALL TO authenticated
  USING (public.can_use_leads()) WITH CHECK (public.can_use_leads());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales_pitches TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.sales_templates TO authenticated;

-- Timestamps; a hosting address moves it to live; sent becomes a deal in
-- "Dihubungi" (as a sent job does), replied moves that deal on.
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
    IF NEW.deal_id IS NULL THEN
      INSERT INTO public.sales_deals (title, company, source, stage, url)
      VALUES (left('Redesign ' || NEW.company, 160), NEW.company, 'email',
        'contacted', NEW.website_url)
      RETURNING id INTO new_deal;
      NEW.deal_id := new_deal;
    END IF;
  END IF;
  IF NEW.stage = 'replied' AND NEW.deal_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.stage <> 'replied') THEN
    UPDATE public.sales_deals SET stage = 'proposal'
      WHERE id = NEW.deal_id AND stage IN ('prospect', 'contacted');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sales_pitches_stage ON public.sales_pitches;
CREATE TRIGGER sales_pitches_stage BEFORE INSERT OR UPDATE ON public.sales_pitches
  FOR EACH ROW EXECUTE FUNCTION sales_pitch_stage();

-- The public page counts its opens (service key only).
CREATE OR REPLACE FUNCTION public.sales_pitch_viewed(p_slug text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE sales_pitches SET views = views + 1, last_viewed_at = now()
  WHERE slug = p_slug AND preview_url IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.sales_pitch_viewed(text) FROM public, anon, authenticated;

INSERT INTO public.sales_templates (key, subject, body) VALUES (
  'redesign_pitch',
  'A fresh take on the {company} website',
  E'Hi {company} team,\n\nI came across {website} and liked what you do, so we took the liberty of redesigning the homepage to show how it could look and work today: faster, clearer on mobile, and easier for visitors to get in touch.\n\nYou can see it here: {link}\n\nNo strings attached. If you like the direction, we can design and build the full site for you (Webflow, Framer, WordPress or custom code), and we are happy to walk you through it in a short call.\n\nBest regards,\nEvan\nKretya Studio\nkretyastudio.com'
) ON CONFLICT (key) DO NOTHING;

NOTIFY pgrst, 'reload schema';
