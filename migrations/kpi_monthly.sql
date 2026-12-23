-- Monthly KPI (replaces the SLA / 360 / quality score from January 2027).
--
-- Each employee gets one score a month, 0–100:
--   work  = project share x project KPIs + internal share x internal KPIs
--   final = 20 x (0.8 x work + 0.2 x attitude), capped at 100
-- The shares come from the days worked in each mode. The formula, the KPIs
-- per role and their weights live in src/entities/performance/lib/
-- kpi-monthly.ts; this file only stores what people fill in.
--
--   profiles.kpi_role       which KPI list someone is scored on. NULL follows
--                           the job title (Designer → uiux); set it for a
--                           brand designer.
--   kpi_day_allocations     project / internal days per week, filled in by a
--                           PM (never their own) or a stakeholder.
--   kpi_month_reviews       one person's month: attitude, final score, and
--                           when it was published.
--   kpi_month_scores        1–5 per KPI. NULL = not scored that month (its
--                           weight goes to the others). The weight is kept
--                           with the score, so changing the KPI list later
--                           doesn't change past months.
--
-- Employees read their own month once it's published. A published month is
-- closed: its days and scores can't change until a stakeholder withdraws it.
-- Quarters up to 2026-Q4 keep the old score (kpi_phase_sla.sql).
--
-- Run after harden_profiles_and_rls.sql, invoices_pm_read_and_cleanup.sql
-- (is_pm) and notify_tasks_projects_kpi.sql. Idempotent.

-- 1. KPI role ------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS kpi_role text;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_kpi_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_kpi_role_check
  CHECK (kpi_role IS NULL OR kpi_role IN ('uiux', 'brand', 'pm', 'webflow'));
COMMENT ON COLUMN public.profiles.kpi_role IS
  'KPI list used for the monthly score; NULL follows job_title';

-- profiles grants are per column (harden_profiles_and_rls.sql).
GRANT SELECT (kpi_role), UPDATE (kpi_role) ON public.profiles TO authenticated;

-- guard_profile_changes doesn't know this column: only stakeholders change it.
CREATE OR REPLACE FUNCTION public.guard_profile_kpi_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Server-side code (service role, triggers without a user) is trusted.
  IF auth.uid() IS NULL OR coalesce(auth.role(), '') <> 'authenticated' THEN
    RETURN NEW;
  END IF;
  IF NEW.kpi_role IS DISTINCT FROM OLD.kpi_role AND NOT is_stakeholder() THEN
    RAISE EXCEPTION 'Only admins can change these profile fields'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_profile_kpi_role ON public.profiles;
CREATE TRIGGER guard_profile_kpi_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_kpi_role();

-- 2. Tables ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kpi_month_reviews (
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  month text NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  kpi_role text NOT NULL
    CHECK (kpi_role IN ('uiux', 'brand', 'pm', 'webflow')),
  attitude_score smallint CHECK (attitude_score BETWEEN 1 AND 5),
  attitude_note text CHECK (length(attitude_note) <= 2000),
  -- Unrounded, written when the month is published.
  final_score numeric CHECK (final_score BETWEEN 0 AND 100),
  published_at timestamptz,
  published_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, month),
  CONSTRAINT kpi_month_reviews_published_check
    CHECK (published_at IS NULL OR final_score IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS kpi_month_reviews_month_idx
  ON public.kpi_month_reviews (month);

CREATE TABLE IF NOT EXISTS public.kpi_month_scores (
  user_id uuid NOT NULL,
  month text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('project', 'internal')),
  kpi_key text NOT NULL CHECK (length(kpi_key) BETWEEN 1 AND 60),
  weight smallint NOT NULL CHECK (weight BETWEEN 1 AND 100),
  score smallint CHECK (score BETWEEN 1 AND 5),
  note text CHECK (length(note) <= 2000),
  PRIMARY KEY (user_id, month, mode, kpi_key),
  FOREIGN KEY (user_id, month)
    REFERENCES public.kpi_month_reviews (user_id, month)
    ON UPDATE CASCADE ON DELETE CASCADE
);

-- One row per person per week, cut at the month's edges: the week of
-- 29 March – 2 April is two rows, starting 29 March and 1 April.
CREATE TABLE IF NOT EXISTS public.kpi_day_allocations (
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  week_start date NOT NULL,
  month text NOT NULL,
  project_days numeric(3, 1) NOT NULL
    CHECK (project_days BETWEEN 0 AND 5 AND project_days * 2 = floor(project_days * 2)),
  internal_days numeric(3, 1) NOT NULL
    CHECK (internal_days BETWEEN 0 AND 5 AND internal_days * 2 = floor(internal_days * 2)),
  updated_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, week_start),
  CONSTRAINT kpi_day_allocations_week_check
    CHECK (project_days + internal_days BETWEEN 0.5 AND 5),
  CONSTRAINT kpi_day_allocations_month_check CHECK (
    month = lpad(extract(year FROM week_start)::int::text, 4, '0')
      || '-' || lpad(extract(month FROM week_start)::int::text, 2, '0')
  )
);
CREATE INDEX IF NOT EXISTS kpi_day_allocations_month_idx
  ON public.kpi_day_allocations (month);

-- 3. Access ----------------------------------------------------------------------
-- SECURITY DEFINER: a PM can't read the reviews, but their edits must stop
-- once the month is published.
CREATE OR REPLACE FUNCTION public.kpi_month_published(p_user_id uuid, p_month text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM kpi_month_reviews
    WHERE user_id = p_user_id AND month = p_month AND published_at IS NOT NULL
  );
$$;
REVOKE ALL ON FUNCTION public.kpi_month_published(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kpi_month_published(uuid, text) TO authenticated;

-- Whose month is published: PMs see that those days are closed, not the score.
CREATE OR REPLACE FUNCTION public.kpi_published_users(p_month text)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT user_id FROM kpi_month_reviews
  WHERE month = p_month AND published_at IS NOT NULL
    AND (is_stakeholder() OR is_pm());
$$;
REVOKE ALL ON FUNCTION public.kpi_published_users(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kpi_published_users(text) TO authenticated;

ALTER TABLE public.kpi_month_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpi_month_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpi_day_allocations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS kpi_month_reviews_read ON public.kpi_month_reviews;
CREATE POLICY kpi_month_reviews_read ON public.kpi_month_reviews
  FOR SELECT TO authenticated
  USING (is_stakeholder() OR (user_id = auth.uid() AND published_at IS NOT NULL));
DROP POLICY IF EXISTS kpi_month_reviews_write ON public.kpi_month_reviews;
CREATE POLICY kpi_month_reviews_write ON public.kpi_month_reviews
  FOR ALL TO authenticated
  USING (is_stakeholder() AND user_id <> auth.uid())
  WITH CHECK (is_stakeholder() AND user_id <> auth.uid());

DROP POLICY IF EXISTS kpi_month_scores_read ON public.kpi_month_scores;
CREATE POLICY kpi_month_scores_read ON public.kpi_month_scores
  FOR SELECT TO authenticated
  USING (
    is_stakeholder()
    OR (user_id = auth.uid() AND kpi_month_published(user_id, month))
  );
DROP POLICY IF EXISTS kpi_month_scores_write ON public.kpi_month_scores;
CREATE POLICY kpi_month_scores_write ON public.kpi_month_scores
  FOR ALL TO authenticated
  USING (
    is_stakeholder() AND user_id <> auth.uid()
    AND NOT kpi_month_published(user_id, month)
  )
  WITH CHECK (
    is_stakeholder() AND user_id <> auth.uid()
    AND NOT kpi_month_published(user_id, month)
  );

DROP POLICY IF EXISTS kpi_day_allocations_read ON public.kpi_day_allocations;
CREATE POLICY kpi_day_allocations_read ON public.kpi_day_allocations
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR is_stakeholder() OR is_pm());
DROP POLICY IF EXISTS kpi_day_allocations_write ON public.kpi_day_allocations;
CREATE POLICY kpi_day_allocations_write ON public.kpi_day_allocations
  FOR ALL TO authenticated
  USING (
    (is_stakeholder() OR is_pm()) AND user_id <> auth.uid()
    AND NOT kpi_month_published(user_id, month)
  )
  WITH CHECK (
    (is_stakeholder() OR is_pm()) AND user_id <> auth.uid()
    AND NOT kpi_month_published(user_id, month)
  );

REVOKE ALL ON public.kpi_month_reviews, public.kpi_month_scores,
  public.kpi_day_allocations FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kpi_month_reviews,
  public.kpi_month_scores, public.kpi_day_allocations TO authenticated;

-- 4. Saving a month ----------------------------------------------------------------
-- The whole form at once. p_scores: [{ "mode": text, "key": text,
-- "weight": int, "score": int | null, "note": text | null }].
CREATE OR REPLACE FUNCTION public.save_kpi_month(
  p_user_id uuid,
  p_month text,
  p_role text,
  p_attitude int,
  p_attitude_note text,
  p_scores jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_published timestamptz;
BEGIN
  IF NOT is_stakeholder() OR p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Kamu tidak bisa menilai anggota ini' USING ERRCODE = '42501';
  END IF;

  -- Every mode's weights must add up to 100.
  IF (SELECT count(*) FROM (
        SELECT 1 FROM jsonb_array_elements(coalesce(p_scores, '[]'::jsonb)) s
        GROUP BY s ->> 'mode'
        HAVING sum((s ->> 'weight')::int) = 100
      ) ok) <> 2 THEN
    RAISE EXCEPTION 'Total bobot tiap mode harus 100' USING ERRCODE = '22023';
  END IF;

  INSERT INTO kpi_month_reviews
    (user_id, month, kpi_role, attitude_score, attitude_note, updated_by)
  VALUES
    (p_user_id, p_month, p_role, p_attitude, nullif(btrim(p_attitude_note), ''), auth.uid())
  ON CONFLICT (user_id, month) DO NOTHING;

  SELECT published_at INTO v_published FROM kpi_month_reviews
   WHERE user_id = p_user_id AND month = p_month
   FOR UPDATE;
  IF v_published IS NOT NULL THEN
    RAISE EXCEPTION 'Nilai bulan ini sudah diterbitkan' USING ERRCODE = '55000';
  END IF;

  UPDATE kpi_month_reviews
     SET kpi_role = p_role,
         attitude_score = p_attitude,
         attitude_note = nullif(btrim(p_attitude_note), ''),
         updated_by = auth.uid(),
         updated_at = now()
   WHERE user_id = p_user_id AND month = p_month;

  DELETE FROM kpi_month_scores WHERE user_id = p_user_id AND month = p_month;
  INSERT INTO kpi_month_scores (user_id, month, mode, kpi_key, weight, score, note)
  SELECT p_user_id, p_month, s ->> 'mode', s ->> 'key', (s ->> 'weight')::int,
         (s ->> 'score')::int, nullif(btrim(s ->> 'note'), '')
    FROM jsonb_array_elements(p_scores) s;
END;
$$;
REVOKE ALL ON FUNCTION public.save_kpi_month(uuid, text, text, int, text, jsonb)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_kpi_month(uuid, text, text, int, text, jsonb)
  TO authenticated;

-- 5. Notify the employee when their score is out -------------------------------------
CREATE OR REPLACE FUNCTION public.trg_kpi_month_published_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_month int := split_part(NEW.month, '-', 2)::int;
  v_label text;
BEGIN
  IF NEW.published_at IS NULL OR OLD.published_at IS NOT NULL THEN RETURN NEW; END IF;
  v_label := (ARRAY['Januari','Februari','Maret','April','Mei','Juni','Juli',
    'Agustus','September','Oktober','November','Desember'])[v_month]
    || ' ' || split_part(NEW.month, '-', 1);
  PERFORM create_notification(
    NEW.user_id,
    'Nilai KPI ' || v_label || ' sudah keluar',
    'Lihat nilai dan rinciannya di Kinerja',
    'kpi_scored',
    '/performance?period=' || split_part(NEW.month, '-', 1)
      || '-Q' || ((v_month - 1) / 3 + 1) || '&month=' || NEW.month
  );
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS kpi_month_reviews_notify ON public.kpi_month_reviews;
CREATE TRIGGER kpi_month_reviews_notify
  AFTER UPDATE OF published_at ON public.kpi_month_reviews
  FOR EACH ROW EXECUTE FUNCTION public.trg_kpi_month_published_notify();
