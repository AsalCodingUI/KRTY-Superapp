-- Monthly KPI, part 3: internal work comes from one project's task board
-- ("Side Task"). Run after kpi_monthly_inputs.sql. Safe to run more than once.
--
-- * projects.kpi_board: the one board the internal KPI reads. Set in the
--   project's settings by a stakeholder; this file picks "Side Task" when
--   exactly one project has that name.
-- * project_tasks.status gets 'paused' (a client project came in), on that
--   board's cards only.
-- * kpi_briefs: what the KPI keeps per card, next to the task itself: the
--   first deadline (the team can change the card's date), pauses, where a
--   case study comes from and the client's permission, and the rubric.
--   To do = in stock, in progress, paused, review = waiting for a score,
--   done = counts towards the target once the rubric is 4.0 or more.
--   Only cards with a kind of work (output_type) are briefs ("Brief KPI");
--   the others are other internal tasks: scored, but not in the stock or
--   the target.
-- * kpi_day_allocations.other_days: the internal days that went to those
--   other tasks. The target comes from the rest.

-- 1. Tables ------------------------------------------------------------------------
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS kpi_board boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS projects_one_kpi_board
  ON public.projects (kpi_board) WHERE kpi_board;

ALTER TABLE public.project_tasks DROP CONSTRAINT IF EXISTS project_tasks_status_check;
ALTER TABLE public.project_tasks ADD CONSTRAINT project_tasks_status_check
  CHECK (status IN ('todo', 'in_progress', 'paused', 'review', 'done'));

-- As in notify_more.sql, with the new status.
CREATE OR REPLACE FUNCTION public.task_status_label(s text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE s
    WHEN 'todo' THEN 'Akan dikerjakan'
    WHEN 'in_progress' THEN 'Dikerjakan'
    WHEN 'paused' THEN 'Dijeda'
    WHEN 'review' THEN 'Review'
    WHEN 'done' THEN 'Selesai'
    ELSE coalesce(s, '-')
  END
$$;

ALTER TABLE public.kpi_day_allocations
  ADD COLUMN IF NOT EXISTS other_days numeric(3, 1) NOT NULL DEFAULT 0;
ALTER TABLE public.kpi_day_allocations
  DROP CONSTRAINT IF EXISTS kpi_day_allocations_other_check;
ALTER TABLE public.kpi_day_allocations
  ADD CONSTRAINT kpi_day_allocations_other_check CHECK (
    other_days BETWEEN 0 AND internal_days AND other_days * 2 = floor(other_days * 2)
  );

CREATE TABLE IF NOT EXISTS public.kpi_briefs (
  task_id uuid PRIMARY KEY REFERENCES public.project_tasks (id) ON DELETE CASCADE,
  -- Null: another internal task, not a brief.
  output_type text CHECK (output_type IN
    ('case_study', 'shot', 'concept', 'template', 'section', 'sop', 'asset')),
  -- Made from a client's project; null until someone says.
  from_client boolean,
  client_permission boolean NOT NULL DEFAULT false,
  -- Was a client's project, became an own concept: never late.
  swapped boolean NOT NULL DEFAULT false,
  -- The deadline that counts; only a stakeholder moves it once it's set.
  due_on date,
  -- Days spent paused since then; they extend the deadline.
  paused_days int NOT NULL DEFAULT 0,
  paused_on date,
  started_on date,
  -- First time it was ready for review.
  submitted_on date,
  c_brief smallint CHECK (c_brief BETWEEN 1 AND 5),
  c_visual smallint CHECK (c_visual BETWEEN 1 AND 5),
  c_consistent smallint CHECK (c_consistent BETWEEN 1 AND 5),
  c_ready smallint CHECK (c_ready BETWEEN 1 AND 5),
  c_explain smallint CHECK (c_explain BETWEEN 1 AND 5),
  -- Null until all five are scored (same weights as kpi_rubric_reviews).
  average numeric(3, 2) GENERATED ALWAYS AS (
    (c_brief * 25 + c_visual * 25 + c_consistent * 20 + c_ready * 15
      + c_explain * 15) / 100.0
  ) STORED,
  note text CHECK (length(note) <= 2000),
  -- The day it got its score; when it passes later on, the day it passed.
  reviewed_on date,
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  -- Who was on the card when it was scored: they get the credit.
  credited uuid[] NOT NULL DEFAULT '{}'
);

-- 2. Access ------------------------------------------------------------------------
ALTER TABLE public.kpi_briefs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS kpi_briefs_read ON public.kpi_briefs;
CREATE POLICY kpi_briefs_read ON public.kpi_briefs
  FOR SELECT TO authenticated
  USING (
    is_stakeholder() OR is_pm() OR auth.uid() = ANY (credited)
    OR EXISTS (
      SELECT 1 FROM project_tasks t
       WHERE t.id = task_id AND auth.uid() = ANY (t.assignee_ids)
    )
  );
DROP POLICY IF EXISTS kpi_briefs_update ON public.kpi_briefs;
CREATE POLICY kpi_briefs_update ON public.kpi_briefs
  FOR UPDATE TO authenticated
  USING (is_stakeholder()) WITH CHECK (is_stakeholder());

-- Rows and dates come from the triggers below.
REVOKE ALL ON public.kpi_briefs FROM anon, authenticated;
GRANT SELECT ON public.kpi_briefs TO authenticated;
GRANT UPDATE (output_type, from_client, client_permission,
  c_brief, c_visual, c_consistent, c_ready, c_explain, note)
  ON public.kpi_briefs TO authenticated;

-- 3. The board ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_kpi_board()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.kpi_board IS DISTINCT FROM
       (CASE WHEN TG_OP = 'UPDATE' THEN OLD.kpi_board ELSE false END)
     AND auth.uid() IS NOT NULL AND NOT is_stakeholder() THEN
    RAISE EXCEPTION 'Hanya stakeholder yang bisa memilih board KPI'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_kpi_board ON public.projects;
CREATE TRIGGER guard_kpi_board
  BEFORE INSERT OR UPDATE OF kpi_board ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.guard_kpi_board();

-- Cards that were there before the board counted start with what they have.
CREATE OR REPLACE FUNCTION public.trg_kpi_board_on()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO kpi_briefs (task_id, due_on, started_on, submitted_on)
  SELECT t.id, t.due_date,
    CASE WHEN t.status <> 'todo' THEN (now() AT TIME ZONE 'Asia/Jakarta')::date END,
    CASE WHEN t.status = 'done' THEN (t.completed_at AT TIME ZONE 'Asia/Jakarta')::date
         WHEN t.status = 'review' THEN (now() AT TIME ZONE 'Asia/Jakarta')::date END
    FROM project_tasks t
   WHERE t.project_id = NEW.id AND t.parent_id IS NULL
  ON CONFLICT (task_id) DO NOTHING;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS kpi_board_on ON public.projects;
CREATE TRIGGER kpi_board_on
  AFTER INSERT OR UPDATE OF kpi_board ON public.projects
  FOR EACH ROW WHEN (NEW.kpi_board)
  EXECUTE FUNCTION public.trg_kpi_board_on();

-- Makes this project the KPI board (there is one), or none with null.
CREATE OR REPLACE FUNCTION public.set_kpi_board(p_project_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_stakeholder() THEN
    RAISE EXCEPTION 'Hanya stakeholder yang bisa memilih board KPI'
      USING ERRCODE = '42501';
  END IF;
  UPDATE projects SET kpi_board = false
   WHERE kpi_board AND id IS DISTINCT FROM p_project_id;
  UPDATE projects SET kpi_board = true
   WHERE id = p_project_id AND NOT kpi_board;
END;
$$;
REVOKE ALL ON FUNCTION public.set_kpi_board(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_kpi_board(uuid) TO authenticated;

-- 4. What a card's changes mean ------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_project_tasks_kpi_brief()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  -- Server jobs (no session) act for the office.
  v_staff boolean := auth.uid() IS NULL OR is_stakeholder();
  v_board boolean;
  v_new boolean := TG_OP = 'INSERT';
  v_moved boolean;
  v_dated boolean;
  v_first boolean := false;
  v_names text;
  v_link text := '/projects/' || NEW.project_id || '/tasks?task=' || NEW.id;
  b kpi_briefs;
BEGIN
  v_moved := v_new OR OLD.status IS DISTINCT FROM NEW.status;
  v_dated := v_new OR OLD.due_date IS DISTINCT FROM NEW.due_date;
  SELECT kpi_board INTO v_board FROM projects WHERE id = NEW.project_id;
  v_board := coalesce(v_board, false) AND NEW.parent_id IS NULL;
  IF v_moved AND NEW.status = 'paused' AND NOT v_board THEN
    RAISE EXCEPTION 'Dijeda hanya untuk kartu di board kerja internal'
      USING ERRCODE = '22023';
  END IF;
  IF NOT v_board THEN RETURN NULL; END IF;

  INSERT INTO kpi_briefs (task_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  SELECT * INTO b FROM kpi_briefs WHERE task_id = NEW.id FOR UPDATE;

  -- The first date counts; after that only a stakeholder's change does.
  IF v_dated AND (v_staff OR b.due_on IS NULL) THEN
    b.due_on := NEW.due_date;
    b.paused_days := 0;
    IF b.paused_on IS NOT NULL THEN b.paused_on := v_today; END IF;
  END IF;

  IF v_moved THEN
    IF NEW.status <> 'todo' AND b.started_on IS NULL THEN
      -- A client's work isn't shown without their yes.
      IF b.from_client AND NOT b.client_permission THEN
        RAISE EXCEPTION 'Izin klien belum ada, jadi belum bisa dikerjakan'
          USING ERRCODE = 'P0001', HINT = 'kpi_permission';
      ELSIF b.output_type = 'case_study' AND b.from_client IS NULL THEN
        RAISE EXCEPTION 'Isi dulu asal case study ini'
          USING ERRCODE = 'P0001', HINT = 'kpi_source';
      END IF;
      b.started_on := v_today;
      v_first := NOT v_new;
    END IF;
    IF NEW.status = 'paused' THEN
      b.paused_on := v_today;
    ELSIF b.paused_on IS NOT NULL THEN
      b.paused_days := b.paused_days + (v_today - b.paused_on);
      b.paused_on := NULL;
    END IF;
    IF NEW.status IN ('review', 'done') THEN
      b.submitted_on := coalesce(b.submitted_on, v_today);
    END IF;
  END IF;

  UPDATE kpi_briefs
     SET due_on = b.due_on, paused_days = b.paused_days, paused_on = b.paused_on,
         started_on = b.started_on, submitted_on = b.submitted_on
   WHERE task_id = NEW.id;

  IF v_moved AND (v_first OR NEW.status = 'review') THEN
    SELECT string_agg(coalesce(nullif(btrim(full_name), ''), 'Tanpa nama'), ', ' ORDER BY full_name)
      INTO v_names FROM profiles WHERE id = ANY (NEW.assignee_ids);
    -- Everyone who hands out briefs hears it, also when they moved the card.
    -- Another task doesn't come out of the stock.
    IF v_first AND b.output_type IS NOT NULL THEN
      PERFORM notify_stakeholders(
        'Brief diambil, siapkan penggantinya',
        coalesce(v_names, 'Belum ada orangnya') || ' mulai ' || left(NEW.title, 80)
          || '. Buat 1 brief baru dalam 2 hari kerja.',
        'kpi_brief', v_link);
    END IF;
    IF NEW.status = 'review' THEN
      PERFORM notify_stakeholders(
        'Karya internal siap dinilai',
        left(NEW.title, 100) || coalesce(' · ' || v_names, ''),
        'kpi_brief', v_link, auth.uid());
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS project_tasks_kpi_brief ON public.project_tasks;
CREATE TRIGGER project_tasks_kpi_brief
  AFTER INSERT OR UPDATE ON public.project_tasks
  FOR EACH ROW EXECUTE FUNCTION public.trg_project_tasks_kpi_brief();

-- A scored card holds someone's result: only a stakeholder deletes it, or
-- takes it off the board.
CREATE OR REPLACE FUNCTION public.guard_kpi_scored_task()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT is_stakeholder()
     AND EXISTS (
       SELECT 1 FROM kpi_briefs WHERE task_id = OLD.id AND reviewed_on IS NOT NULL
     ) THEN
    IF TG_OP = 'DELETE'
       OR NEW.project_id IS DISTINCT FROM OLD.project_id
       OR NEW.parent_id IS DISTINCT FROM OLD.parent_id THEN
      RAISE EXCEPTION 'Kartu yang sudah dinilai hanya bisa dihapus stakeholder'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
DROP TRIGGER IF EXISTS guard_kpi_scored_task ON public.project_tasks;
CREATE TRIGGER guard_kpi_scored_task
  BEFORE DELETE OR UPDATE OF project_id, parent_id ON public.project_tasks
  FOR EACH ROW EXECUTE FUNCTION public.guard_kpi_scored_task();

-- 5. Scoring a card ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_kpi_brief()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_average numeric;
  v_task project_tasks;
BEGIN
  IF NEW.from_client IS DISTINCT FROM OLD.from_client AND NEW.submitted_on IS NULL THEN
    NEW.swapped := coalesce(OLD.from_client, false) AND NEW.from_client IS FALSE;
  END IF;
  IF NEW.from_client IS NOT TRUE THEN NEW.client_permission := false; END IF;

  IF (NEW.c_brief, NEW.c_visual, NEW.c_consistent, NEW.c_ready, NEW.c_explain)
     IS NOT DISTINCT FROM
     (OLD.c_brief, OLD.c_visual, OLD.c_consistent, OLD.c_ready, OLD.c_explain) THEN
    RETURN NEW;
  END IF;

  v_average := (NEW.c_brief * 25 + NEW.c_visual * 25 + NEW.c_consistent * 20
    + NEW.c_ready * 15 + NEW.c_explain * 15) / 100.0;
  IF v_average IS NULL THEN
    NEW.reviewed_on := NULL;
    NEW.reviewed_by := NULL;
    NEW.credited := '{}';
    RETURN NEW;
  END IF;

  SELECT * INTO v_task FROM project_tasks WHERE id = NEW.task_id;
  IF v_task.status NOT IN ('review', 'done') THEN
    RAISE EXCEPTION 'Pindahkan kartunya ke Review dulu' USING ERRCODE = '22023';
  END IF;
  -- Nobody scores themselves.
  NEW.credited := array_remove(v_task.assignee_ids, auth.uid());
  IF cardinality(NEW.credited) = 0 THEN
    RAISE EXCEPTION 'Tidak ada orang lain di kartu ini untuk dinilai'
      USING ERRCODE = '22023';
  END IF;
  -- Correcting a score that already passed doesn't move it to another month.
  IF OLD.average IS NULL OR OLD.average < 4 OR v_average < 4 THEN
    NEW.reviewed_on := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  END IF;
  NEW.reviewed_by := auth.uid();

  PERFORM create_notification(
    p.id,
    CASE WHEN v_average >= 4 THEN 'Karya internalmu lulus rubrik'
         ELSE 'Karya internalmu perlu direvisi' END,
    left(v_task.title, 100) || ' · ' || replace(round(v_average, 1)::text, '.', ',') || ' dari 5',
    'kpi_brief',
    '/projects/' || v_task.project_id || '/tasks?task=' || v_task.id
  ) FROM profiles p WHERE p.id = ANY (NEW.credited);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_kpi_brief ON public.kpi_briefs;
CREATE TRIGGER guard_kpi_brief
  BEFORE UPDATE ON public.kpi_briefs
  FOR EACH ROW EXECUTE FUNCTION public.guard_kpi_brief();

-- 6. Reading -------------------------------------------------------------------------
-- The board's cards that matter from a day on: everything unfinished, and
-- what was scored since. Your own; PMs and stakeholders see everyone's.
CREATE OR REPLACE FUNCTION public.kpi_internal_briefs(p_since date)
RETURNS TABLE (
  task_id uuid, project_id uuid, title text, status text, people uuid[],
  output_type text, from_client boolean, client_permission boolean, swapped boolean,
  due_on date, paused_days int, paused_on date, started_on date, submitted_on date,
  stages int, stages_done int, draft_ready boolean,
  c_brief smallint, c_visual smallint, c_consistent smallint, c_ready smallint,
  c_explain smallint, average numeric, note text, reviewed_on date
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id, t.project_id, t.title, t.status, w.people,
    b.output_type, b.from_client, b.client_permission, b.swapped,
    b.due_on, b.paused_days, b.paused_on, b.started_on, b.submitted_on,
    s.n::int, s.done::int,
    -- A stage called "siap review" that is ticked, or all of them.
    t.status = 'review' OR s.ready OR (s.n > 0 AND s.done = s.n),
    b.c_brief, b.c_visual, b.c_consistent, b.c_ready, b.c_explain,
    b.average, b.note, b.reviewed_on
  FROM project_tasks t
  JOIN projects p ON p.id = t.project_id AND p.kpi_board
  JOIN kpi_briefs b ON b.task_id = t.id
  CROSS JOIN LATERAL (
    SELECT CASE WHEN b.reviewed_on IS NULL THEN t.assignee_ids ELSE b.credited END AS people
  ) w
  CROSS JOIN LATERAL (
    SELECT count(*) AS n, count(*) FILTER (WHERE c.done) AS done,
      coalesce(bool_or(c.done AND c.title ILIKE '%siap review%'), false) AS ready
    FROM project_tasks c WHERE c.parent_id = t.id
  ) s
  WHERE t.parent_id IS NULL
    AND (t.status <> 'done' OR b.reviewed_on IS NULL OR b.reviewed_on >= p_since)
    AND (is_stakeholder() OR is_pm() OR auth.uid() = ANY (w.people));
$$;
REVOKE ALL ON FUNCTION public.kpi_internal_briefs(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kpi_internal_briefs(date) TO authenticated;

-- Which cards are briefs, for the label on the board: everyone who sees the
-- board sees it (the rest of kpi_briefs is only for who's on the card).
CREATE OR REPLACE FUNCTION public.kpi_brief_cards()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT b.task_id
    FROM kpi_briefs b
    JOIN project_tasks t ON t.id = b.task_id AND t.parent_id IS NULL
    JOIN projects p ON p.id = t.project_id AND p.kpi_board
   WHERE b.output_type IS NOT NULL
     AND (can_access_project(p.id) OR auth.uid() = ANY (t.assignee_ids));
$$;
REVOKE ALL ON FUNCTION public.kpi_brief_cards() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kpi_brief_cards() TO authenticated;

-- Which client projects everyone was on between two days, to help fill in
-- the working days (PMs can't open every project, so only the names).
CREATE OR REPLACE FUNCTION public.kpi_projects_held(p_from date, p_to date)
RETURNS TABLE (user_id uuid, name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT a.user_id, p.name
    FROM project_assignments a
    JOIN projects p ON p.id = a.project_id
   WHERE (is_stakeholder() OR is_pm())
     AND NOT p.kpi_board
     AND p.status::text IN ('Active', 'Review', 'Completed')
     AND p.start_date <= p_to
     -- A project that runs over its end date is still being worked on.
     AND (p.end_date >= p_from OR p.status::text IN ('Active', 'Review'))
   ORDER BY p.name;
$$;
REVOKE ALL ON FUNCTION public.kpi_projects_held(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kpi_projects_held(date, date) TO authenticated;

-- 7. "Side Task" -----------------------------------------------------------------------
UPDATE public.projects SET kpi_board = true
 WHERE lower(btrim(name)) = 'side task'
   AND NOT EXISTS (SELECT 1 FROM public.projects WHERE kpi_board)
   AND (SELECT count(*) FROM public.projects WHERE lower(btrim(name)) = 'side task') = 1;
