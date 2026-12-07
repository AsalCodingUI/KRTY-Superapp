-- Outreach starts from a chat: a teammate tells Mikel "I want to redesign
-- (or I redesigned) <site>", Mikel looks the company up and adds the pitch
-- with what he found and an email written for them (sales_add_pitch).
-- research: Markdown, what the company does, who it serves, what the
-- current site gets wrong. requested_by: who asked (a name, not an
-- account: requests come from Discord too). Idempotent.
ALTER TABLE public.sales_pitches
  ADD COLUMN IF NOT EXISTS research text
    CHECK (length(research) <= 12000),
  ADD COLUMN IF NOT EXISTS requested_by text
    CHECK (length(requested_by) <= 80);

NOTIFY pgrst, 'reload schema';
