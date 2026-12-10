-- Outreach: "Deploy" asks Mikel (Hermes webhook pitch-deploy) to build the
-- pitch's GitHub repo and upload it to preview.kretyastudio.com/<slug>/.
-- deploy_requested_at: when it was asked (cleared by the MCP tool when
-- Mikel saves preview_url or deploy_error). deploy_error: why the last
-- deploy failed, in Mikel's words.
ALTER TABLE public.sales_pitches
  ADD COLUMN IF NOT EXISTS deploy_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS deploy_error text;
NOTIFY pgrst, 'reload schema';
