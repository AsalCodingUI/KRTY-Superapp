import type {
  Delay,
  Dispute,
  WorkReview,
} from "@/app/(main)/performance/actions/kpi-inputs-actions"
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
type ReviewRow = Omit<WorkReview, "project">
type DelayRow = Omit<Delay, "project">

/** Rubric reviews and client delays between two days, newest first, for one
 *  person or for everyone the viewer may see. */
export async function loadWork(
  supabase: Supabase,
  from: string,
  to: string,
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
    works: works.map((w) => ({
      ...w,
      average: w.average === null ? null : Number(w.average),
      project: project(w.project_id),
    })),
    delays: delays.map((d) => ({ ...d, project: project(d.project_id) })),
  }
}

/** One person's inputs over some months. */
export async function loadInputs(
  supabase: Supabase,
  userId: string,
  months: string[],
) {
  const [work, self, disputes] = await Promise.all([
    loadWork(
      supabase,
      `${months[0]}-01`,
      monthEnd(months[months.length - 1]),
      userId,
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
    selfScores: (self.data ?? []) as SelfRow[],
    disputes: ((disputes.data ?? []) as Dispute[]).map((d) => ({
      ...d,
      contested_score: Number(d.contested_score),
    })),
  }
}
