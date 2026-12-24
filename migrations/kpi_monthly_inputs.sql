-- Monthly KPI, part 2: what the scores are based on, and what follows them.
-- Run after kpi_monthly.sql. Safe to run more than once.
--
-- * kpi_rubric_reviews: one work (a deliverable or an internal piece) scored
--   on five criteria. Under 4.0 it has to be revised before it ships.
--   Stakeholders score everything, PMs only "ready to hand over".
-- * kpi_delay_logs: a delay caused by the client. PMs and stakeholders log
--   it; it doesn't count against the person's "on time".
-- * kpi_self_scores: the employee's own 1–5 per KPI, only to compare.
-- * kpi_bonuses: up to 5 points a month, each with a reason.
-- * kpi_disputes: the employee contests a published month, until
--   kpi_month_reviews.dispute_until (5 working days, worked out by the app
--   because the holidays live there).

-- 1. Tables ----------------------------------------------------------------------
ALTER TABLE public.kpi_month_reviews
  ADD COLUMN IF NOT EXISTS dispute_until date;

CREATE TABLE IF NOT EXISTS public.kpi_rubric_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  mode text NOT NULL CHECK (mode IN ('project', 'internal')),
  project_id uuid REFERENCES public.projects (id) ON DELETE SET NULL,
  link text CHECK (link ~* '^https?://' AND length(link) <= 1000),
  -- Counts towards the month this day is in.
  reviewed_on date NOT NULL,
  c_brief smallint CHECK (c_brief BETWEEN 1 AND 5),
  c_visual smallint CHECK (c_visual BETWEEN 1 AND 5),
  c_consistent smallint CHECK (c_consistent BETWEEN 1 AND 5),
  c_ready smallint CHECK (c_ready BETWEEN 1 AND 5),
  c_explain smallint CHECK (c_explain BETWEEN 1 AND 5),
  -- Null until all five are scored.
  average numeric(3, 2) GENERATED ALWAYS AS (
    (c_brief * 25 + c_visual * 25 + c_consistent * 20 + c_ready * 15
      + c_explain * 15) / 100.0
  ) STORED,
  note text CHECK (length(note) <= 2000),
  created_by uuid DEFAULT auth.uid() REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kpi_rubric_reviews_day_idx
  ON public.kpi_rubric_reviews (reviewed_on, user_id);

CREATE TABLE IF NOT EXISTS public.kpi_delay_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  project_id uuid REFERENCES public.projects (id) ON DELETE SET NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 2000),
  days smallint NOT NULL CHECK (days BETWEEN 1 AND 365),
  -- The missed deadline; counts towards the month it is in.
  due_on date NOT NULL,
  logged_by uuid DEFAULT auth.uid() REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kpi_delay_logs_day_idx
  ON public.kpi_delay_logs (due_on, user_id);

CREATE TABLE IF NOT EXISTS public.kpi_self_scores (
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  month text NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  mode text NOT NULL CHECK (mode IN ('project', 'internal')),
  kpi_key text NOT NULL CHECK (length(kpi_key) BETWEEN 1 AND 60),
  score smallint CHECK (score BETWEEN 1 AND 5),
  note text CHECK (length(note) <= 2000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, month, mode, kpi_key)
);

CREATE TABLE IF NOT EXISTS public.kpi_bonuses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  month text NOT NULL,
  position smallint NOT NULL,
  points smallint NOT NULL CHECK (points BETWEEN 1 AND 5),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 300),
  FOREIGN KEY (user_id, month)
    REFERENCES public.kpi_month_reviews (user_id, month)
    ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS kpi_bonuses_month_idx
  ON public.kpi_bonuses (user_id, month);

-- One per publication: a score published again can be contested again.
CREATE TABLE IF NOT EXISTS public.kpi_disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  month text NOT NULL,
  score_published_at timestamptz NOT NULL,
  contested_score numeric NOT NULL,
  evidence text NOT NULL CHECK (length(btrim(evidence)) BETWEEN 1 AND 4000),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'accepted', 'rejected')),
  answer text CHECK (length(answer) <= 2000),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  answered_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  answered_at timestamptz,
  UNIQUE (user_id, month, score_published_at),
  FOREIGN KEY (user_id, month)
    REFERENCES public.kpi_month_reviews (user_id, month)
    ON UPDATE CASCADE ON DELETE CASCADE
);

-- 2. Access ----------------------------------------------------------------------
ALTER TABLE public.kpi_rubric_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpi_delay_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpi_self_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpi_bonuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpi_disputes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS kpi_rubric_reviews_read ON public.kpi_rubric_reviews;
CREATE POLICY kpi_rubric_reviews_read ON public.kpi_rubric_reviews
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR is_stakeholder() OR is_pm());
DROP POLICY IF EXISTS kpi_rubric_reviews_insert ON public.kpi_rubric_reviews;
CREATE POLICY kpi_rubric_reviews_insert ON public.kpi_rubric_reviews
  FOR INSERT TO authenticated
  WITH CHECK ((is_stakeholder() OR is_pm()) AND user_id <> auth.uid());
DROP POLICY IF EXISTS kpi_rubric_reviews_update ON public.kpi_rubric_reviews;
CREATE POLICY kpi_rubric_reviews_update ON public.kpi_rubric_reviews
  FOR UPDATE TO authenticated
  USING ((is_stakeholder() OR is_pm()) AND user_id <> auth.uid())
  WITH CHECK ((is_stakeholder() OR is_pm()) AND user_id <> auth.uid());
DROP POLICY IF EXISTS kpi_rubric_reviews_delete ON public.kpi_rubric_reviews;
CREATE POLICY kpi_rubric_reviews_delete ON public.kpi_rubric_reviews
  FOR DELETE TO authenticated
  USING (is_stakeholder() AND user_id <> auth.uid());

-- A PM scores the handover only.
CREATE OR REPLACE FUNCTION public.guard_kpi_rubric_review()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  IF TG_OP = 'UPDATE' THEN
    NEW.created_by := OLD.created_by;
    NEW.created_at := OLD.created_at;
  ELSE
    NEW.created_by := auth.uid();
  END IF;
  IF auth.uid() IS NULL OR is_stakeholder() THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    IF num_nonnulls(NEW.c_brief, NEW.c_visual, NEW.c_consistent, NEW.c_explain) > 0 THEN
      RAISE EXCEPTION 'PM hanya menilai kriteria siap diserahkan' USING ERRCODE = '42501';
    END IF;
  ELSIF (NEW.user_id, NEW.title, NEW.mode, NEW.project_id, NEW.link, NEW.reviewed_on,
         NEW.c_brief, NEW.c_visual, NEW.c_consistent, NEW.c_explain, NEW.note)
        IS DISTINCT FROM
        (OLD.user_id, OLD.title, OLD.mode, OLD.project_id, OLD.link, OLD.reviewed_on,
         OLD.c_brief, OLD.c_visual, OLD.c_consistent, OLD.c_explain, OLD.note) THEN
    RAISE EXCEPTION 'PM hanya menilai kriteria siap diserahkan' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_kpi_rubric_review ON public.kpi_rubric_reviews;
CREATE TRIGGER guard_kpi_rubric_review
  BEFORE INSERT OR UPDATE ON public.kpi_rubric_reviews
  FOR EACH ROW EXECUTE FUNCTION public.guard_kpi_rubric_review();

DROP POLICY IF EXISTS kpi_delay_logs_read ON public.kpi_delay_logs;
CREATE POLICY kpi_delay_logs_read ON public.kpi_delay_logs
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR is_stakeholder() OR is_pm());
DROP POLICY IF EXISTS kpi_delay_logs_write ON public.kpi_delay_logs;
CREATE POLICY kpi_delay_logs_write ON public.kpi_delay_logs
  FOR ALL TO authenticated
  USING ((is_stakeholder() OR is_pm()) AND user_id <> auth.uid())
  WITH CHECK ((is_stakeholder() OR is_pm()) AND user_id <> auth.uid());

DROP POLICY IF EXISTS kpi_self_scores_read ON public.kpi_self_scores;
CREATE POLICY kpi_self_scores_read ON public.kpi_self_scores
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR is_stakeholder());
DROP POLICY IF EXISTS kpi_self_scores_write ON public.kpi_self_scores;
CREATE POLICY kpi_self_scores_write ON public.kpi_self_scores
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND NOT kpi_month_published(user_id, month))
  WITH CHECK (user_id = auth.uid() AND NOT kpi_month_published(user_id, month));

-- Bonuses and disputes are only written by the functions below.
DROP POLICY IF EXISTS kpi_bonuses_read ON public.kpi_bonuses;
CREATE POLICY kpi_bonuses_read ON public.kpi_bonuses
  FOR SELECT TO authenticated
  USING (
    is_stakeholder()
    OR (user_id = auth.uid() AND kpi_month_published(user_id, month))
  );
DROP POLICY IF EXISTS kpi_disputes_read ON public.kpi_disputes;
CREATE POLICY kpi_disputes_read ON public.kpi_disputes
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR is_stakeholder());

REVOKE ALL ON public.kpi_rubric_reviews, public.kpi_delay_logs,
  public.kpi_self_scores, public.kpi_bonuses, public.kpi_disputes
  FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kpi_rubric_reviews,
  public.kpi_delay_logs, public.kpi_self_scores TO authenticated;
GRANT SELECT ON public.kpi_bonuses, public.kpi_disputes TO authenticated;

-- 3. Saving a month with its bonuses ------------------------------------------------
-- save_kpi_month (kpi_monthly.sql) checks who may score and that the month is
-- still open. p_bonuses: [{ "points": int, "reason": text }], 5 points at most.
CREATE OR REPLACE FUNCTION public.save_kpi_month_with_bonus(
  p_user_id uuid,
  p_month text,
  p_role text,
  p_attitude int,
  p_attitude_note text,
  p_scores jsonb,
  p_bonuses jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM save_kpi_month(
    p_user_id, p_month, p_role, p_attitude, p_attitude_note, p_scores
  );
  IF (SELECT coalesce(sum((b ->> 'points')::int), 0)
        FROM jsonb_array_elements(coalesce(p_bonuses, '[]'::jsonb)) b) > 5 THEN
    RAISE EXCEPTION 'Bonus paling banyak 5 poin sebulan' USING ERRCODE = '22023';
  END IF;
  DELETE FROM kpi_bonuses WHERE user_id = p_user_id AND month = p_month;
  INSERT INTO kpi_bonuses (user_id, month, position, points, reason)
  SELECT p_user_id, p_month, b.n, (b.item ->> 'points')::int, btrim(b.item ->> 'reason')
    FROM jsonb_array_elements(coalesce(p_bonuses, '[]'::jsonb))
      WITH ORDINALITY AS b (item, n);
END;
$$;
REVOKE ALL ON FUNCTION public.save_kpi_month_with_bonus(uuid, text, text, int, text, jsonb, jsonb)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_kpi_month_with_bonus(uuid, text, text, int, text, jsonb, jsonb)
  TO authenticated;

-- 4. Contesting a score ----------------------------------------------------------------
-- "2027-02" → "Februari 2027"
CREATE OR REPLACE FUNCTION public.kpi_month_label(p_month text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT (ARRAY['Januari','Februari','Maret','April','Mei','Juni','Juli',
    'Agustus','September','Oktober','November','Desember'])[split_part(p_month, '-', 2)::int]
    || ' ' || split_part(p_month, '-', 1);
$$;

CREATE OR REPLACE FUNCTION public.submit_kpi_dispute(p_month text, p_evidence text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_review kpi_month_reviews;
  v_name text;
  v_query text;
BEGIN
  SELECT * INTO v_review FROM kpi_month_reviews
   WHERE user_id = auth.uid() AND month = p_month AND published_at IS NOT NULL
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nilai bulan ini belum terbit' USING ERRCODE = '42501';
  END IF;
  -- Months published before this column existed: a week.
  IF (now() AT TIME ZONE 'Asia/Jakarta')::date > coalesce(
       v_review.dispute_until,
       (v_review.published_at AT TIME ZONE 'Asia/Jakarta')::date + 7
     ) THEN
    RAISE EXCEPTION 'Batas waktu protes sudah lewat' USING ERRCODE = '55000';
  END IF;

  INSERT INTO kpi_disputes (user_id, month, score_published_at, contested_score, evidence)
  VALUES (auth.uid(), p_month, v_review.published_at, v_review.final_score, btrim(p_evidence));

  SELECT full_name INTO v_name FROM profiles WHERE id = auth.uid();
  v_query := '?period=' || split_part(p_month, '-', 1) || '-Q'
    || ((split_part(p_month, '-', 2)::int - 1) / 3 + 1) || '&month=' || p_month;
  PERFORM notify_stakeholders(
    'Protes nilai KPI baru',
    coalesce(v_name, 'Karyawan') || ' · ' || kpi_month_label(p_month),
    'kpi_dispute',
    '/performance/employee/' || auth.uid() || v_query,
    auth.uid()
  );
END;
$$;
REVOKE ALL ON FUNCTION public.submit_kpi_dispute(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_kpi_dispute(text, text) TO authenticated;

-- Accepting also takes the score back, so it can be corrected and published
-- again.
CREATE OR REPLACE FUNCTION public.answer_kpi_dispute(
  p_id uuid,
  p_accept boolean,
  p_answer text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dispute kpi_disputes;
BEGIN
  SELECT * INTO v_dispute FROM kpi_disputes WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR NOT is_stakeholder() OR v_dispute.user_id = auth.uid() THEN
    RAISE EXCEPTION 'Kamu tidak bisa menjawab protes ini' USING ERRCODE = '42501';
  END IF;
  IF v_dispute.status <> 'open' THEN
    RAISE EXCEPTION 'Protes ini sudah dijawab' USING ERRCODE = '55000';
  END IF;
  IF NOT p_accept AND nullif(btrim(p_answer), '') IS NULL THEN
    RAISE EXCEPTION 'Tulis alasan penolakannya' USING ERRCODE = '22023';
  END IF;

  UPDATE kpi_disputes
     SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END,
         answer = nullif(btrim(p_answer), ''),
         answered_by = auth.uid(),
         answered_at = now()
   WHERE id = p_id;

  -- Only the score that was contested, not one published since.
  IF p_accept THEN
    UPDATE kpi_month_reviews
       SET final_score = NULL, published_at = NULL, published_by = NULL,
           dispute_until = NULL
     WHERE user_id = v_dispute.user_id AND month = v_dispute.month
       AND published_at = v_dispute.score_published_at;
  END IF;

  PERFORM create_notification(
    v_dispute.user_id,
    'Protes nilai ' || kpi_month_label(v_dispute.month)
      || CASE WHEN p_accept THEN ' diterima' ELSE ' ditolak' END,
    CASE WHEN p_accept THEN 'Nilainya diperbaiki dulu, nanti terbit lagi'
         ELSE 'Alasannya bisa dilihat di Kinerja' END,
    'kpi_dispute',
    '/performance?period=' || split_part(v_dispute.month, '-', 1) || '-Q'
      || ((split_part(v_dispute.month, '-', 2)::int - 1) / 3 + 1)
      || '&month=' || v_dispute.month
  );
END;
$$;
REVOKE ALL ON FUNCTION public.answer_kpi_dispute(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.answer_kpi_dispute(uuid, boolean, text) TO authenticated;
