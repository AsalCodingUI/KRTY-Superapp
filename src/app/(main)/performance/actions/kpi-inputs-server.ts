import type {
  Delay,
  Dispute,
  WorkReview,
} from "@/app/(main)/performance/actions/kpi-inputs-actions"
import type { InternalBrief } from "@/entities/performance/lib/kpi-internal"
import type { KpiMode } from "@/entities/performance/lib/kpi-monthly"
import { allRows, monthEnd, type Supabase } from "./kpi-server"

/** Loads what the monthly scores are based on (kpi-inputs-actions.ts writes
 *  it, migrations/kpi_monthly_inputs.sql holds it). */

export type Bonus = { points: number; reason: string }

type SelfRow = {
  month: string
  mode: KpiMode
  kpi_key: string
  score: number | null
  note: string | null
}
type ReviewRow = Omit<WorkReview, "project" | "task">
type DelayRow = Omit<Delay, "project">

/** The KPI board's cards that are unfinished or were scored since a day:
 *  the viewer's own, everyone's for PMs and stakeholders. */
export async function loadBriefs(
  supabase: Supabase,
  since: string,
): Promise<InternalBrief[]> {
  const rows = await allRows<InternalBrief>((a, b) =>
    supabase
      .rpc("kpi_internal_briefs", { p_since: since })
      .order("due_on", { ascending: true, nullsFirst: false })
      .order("task_id")
      .range(a, b),
  )
  return rows.map((r) => ({
    ...r,
    average: r.average === null ? null : Number(r.average),
  }))
}

/** The scored cards as works, one per person on them. */
function worksOf(briefs: InternalBrief[], from: string, to: string) {
  return briefs.flatMap((b): WorkReview[] => {
    const day = b.reviewed_on
    if (!day || day < from || day > to) return []
    return b.people.map((person) => ({
      id: `${b.task_id}:${person}`,
      user_id: person,
      title: b.title,
      mode: "internal",
      project_id: null,
      project: null,
      task: { id: b.task_id, projectId: b.project_id },
      link: null,
      reviewed_on: day,
      c_brief: b.c_brief,
      c_visual: b.c_visual,
      c_consistent: b.c_consistent,
      c_ready: b.c_ready,
      c_explain: b.c_explain,
      average: b.average,
      note: b.note,
    }))
  })
}

/** Rubric reviews and client delays between two days, newest first, for one
 *  person or for everyone the viewer may see. Internal works come from the
 *  KPI board's cards (`briefs`). */
export async function loadWork(
  supabase: Supabase,
  from: string,
  to: string,
  briefs: InternalBrief[],
  userId?: string,
): Promise<{ works: WorkReview[]; delays: Delay[] }> {
  const [works, delays] = await Promise.all([
    allRows<ReviewRow>((a, b) => {
      const query = supabase
        .from("kpi_rubric_reviews")
        .select(
          "id, user_id, title, mode, project_id, link, reviewed_on, c_brief, c_visual, c_consistent, c_ready, c_explain, average, note",
        )
        .gte("reviewed_on", from)
        .lte("reviewed_on", to)
      return (userId ? query.eq("user_id", userId) : query)
        .order("reviewed_on", { ascending: false })
        .order("id")
        .range(a, b)
    }),
    allRows<DelayRow>((a, b) => {
      const query = supabase
        .from("kpi_delay_logs")
        .select("id, user_id, title, project_id, reason, days, due_on")
        .gte("due_on", from)
        .lte("due_on", to)
      return (userId ? query.eq("user_id", userId) : query)
        .order("due_on", { ascending: false })
        .order("id")
        .range(a, b)
    }),
  ])
  const ids = [
    ...new Set(
      [...works, ...delays]
        .map((r) => r.project_id)
        .filter((id): id is string => id !== null),
    ),
  ]
  const names = new Map<string, string>()
  if (ids.length > 0) {
    // Only the projects the viewer may see have a name.
    const { data, error } = await supabase
      .from("projects")
      .select("id, name")
      .in("id", ids)
    if (error) throw new Error(error.message)
    for (const p of data ?? []) names.set(p.id, p.name)
  }
  const project = (id: string | null) => (id ? (names.get(id) ?? null) : null)
  return {
    works: [
      ...works.map((w) => ({
        ...w,
        average: w.average === null ? null : Number(w.average),
        project: project(w.project_id),
        task: null,
      })),
      ...worksOf(briefs, from, to).filter(
        (w) => !userId || w.user_id === userId,
      ),
    ].sort((a, b) => b.reviewed_on.localeCompare(a.reviewed_on)),
    delays: delays.map((d) => ({ ...d, project: project(d.project_id) })),
  }
}

/** One person's inputs over some months. */
export async function loadInputs(
  supabase: Supabase,
  userId: string,
  months: string[],
) {
  const from = `${months[0]}-01`
  // Everyone's for a stakeholder, so only this person's are kept.
  const own = loadBriefs(supabase, from).then((rows) =>
    rows.filter((b) => b.people.includes(userId)),
  )
  const [briefs, work, self, disputes] = await Promise.all([
    own,
    own.then((rows) =>
      loadWork(
        supabase,
        from,
        monthEnd(months[months.length - 1]),
        rows,
        userId,
      ),
    ),
    supabase
      .from("kpi_self_scores")
      .select("month, mode, kpi_key, score, note")
      .eq("user_id", userId)
      .in("month", months),
    supabase
      .from("kpi_disputes")
      .select(
        "id, month, score_published_at, contested_score, evidence, status, answer, submitted_at, answered_at",
      )
      .eq("user_id", userId)
      .in("month", months)
      .order("submitted_at", { ascending: false }),
  ])
  if (self.error) throw new Error(self.error.message)
  if (disputes.error) throw new Error(disputes.error.message)
  return {
    ...work,
    briefs,
    selfScores: (self.data ?? []) as SelfRow[],
    disputes: ((disputes.data ?? []) as Dispute[]).map((d) => ({
      ...d,
      contested_score: Number(d.contested_score),
    })),
  }
}
