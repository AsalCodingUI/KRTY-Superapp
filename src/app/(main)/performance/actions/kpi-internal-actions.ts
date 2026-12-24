"use server"

import {
  OUTPUT_TYPES,
  type InternalBrief,
  type OutputType,
} from "@/entities/performance/lib/kpi-internal"
import {
  isKpiScore,
  kpiRoleOf,
  monthsOf,
  RUBRIC_CRITERIA,
  usesMonthlyKpi,
  type KpiRole,
  type RubricScores,
} from "@/entities/performance/lib/kpi-monthly"
import { todayJakarta } from "@/entities/performance/lib/kpi-phases"
import { getT } from "@/shared/i18n/server"
import { loadBriefs } from "./kpi-inputs-server"
import type { MonthlyPerson } from "./kpi-monthly-actions"
import { allRows, employees, groupBy, personOf, viewer } from "./kpi-server"

/**
 * Internal work on the KPI board ("Side Task"): who has room, their cards,
 * and what a stakeholder fills in on a card. The rules are in
 * entities/performance/lib/kpi-internal.ts and
 * migrations/kpi_internal_work.sql.
 */

type Result<T> = { success: true; data: T } | { success: false; error: string }
type Saved = { success: boolean; error?: string }

export type InternalPerson = MonthlyPerson & {
  role: KpiRole
  /** Internal days so far this quarter, and how many went to other tasks. */
  internalDays: number
  otherDays: number
  /** The latest week with days filled in. */
  latest: { project: number; internal: number; other: number } | null
}

export type InternalWork = {
  /** The board's project; null when none is picked. */
  board: { id: string; name: string } | null
  people: InternalPerson[]
  briefs: InternalBrief[]
}

const MAX_NOTE = 2000

/** The team's internal work in a quarter (stakeholders only). */
export async function getInternalWork(
  quarter: string,
): Promise<Result<InternalWork>> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me?.staff) return { success: false, error: t("errAccess") }
  if (!usesMonthlyKpi(quarter) || quarter.endsWith("All"))
    return { success: false, error: t("loadFailed") }
  try {
    const { supabase } = me
    const months = monthsOf(quarter)
    const [people, briefs, board, days] = await Promise.all([
      employees(supabase),
      loadBriefs(supabase, `${months[0]}-01`),
      supabase
        .from("projects")
        .select("id, name")
        .eq("kpi_board", true)
        .maybeSingle(),
      allRows<{
        user_id: string
        project_days: number
        internal_days: number
        other_days: number
      }>((a, b) =>
        supabase
          .from("kpi_day_allocations")
          .select("user_id, project_days, internal_days, other_days")
          .in("month", months)
          .lte("week_start", todayJakarta())
          .order("week_start")
          .order("user_id")
          .range(a, b),
      ),
    ])
    if (board.error) throw new Error(board.error.message)
    const daysOf = groupBy(days, (d) => d.user_id)
    return {
      success: true,
      data: {
        board: board.data,
        briefs,
        people: people.flatMap((p) => {
          const role = kpiRoleOf(p)
          if (!role) return []
          const weeks = daysOf.get(p.id) ?? []
          const last = weeks.at(-1)
          return [
            {
              ...personOf(p),
              role,
              internalDays: weeks.reduce(
                (sum, w) => sum + Number(w.internal_days),
                0,
              ),
              otherDays: weeks.reduce(
                (sum, w) => sum + Number(w.other_days),
                0,
              ),
              latest: last
                ? {
                    project: Number(last.project_days),
                    internal: Number(last.internal_days),
                    other: Number(last.other_days),
                  }
                : null,
            },
          ]
        }),
      },
    }
  } catch (error) {
    console.error("Internal work failed", error)
    return { success: false, error: t("loadFailed") }
  }
}

/** Makes a project's task board the KPI board, or stops using it. */
export async function setKpiBoard(projectId: string | null): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me?.staff) return { success: false, error: t("errAccess") }
  const { error } = await me.supabase.rpc("set_kpi_board", {
    p_project_id: projectId,
  })
  if (error) {
    console.error("Setting the KPI board failed", error)
    return { success: false, error: t("errSave") }
  }
  return { success: true }
}

/** What a card is, and where it comes from. */
export async function saveBrief(
  taskId: string,
  patch: {
    output_type?: OutputType | null
    from_client?: boolean | null
    client_permission?: boolean
  },
): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me?.staff) return { success: false, error: t("errAccess") }
  if (patch.output_type && !OUTPUT_TYPES.includes(patch.output_type))
    return { success: false, error: t("errSave") }
  const { data, error } = await me.supabase
    .from("kpi_briefs")
    .update({
      ...("output_type" in patch && { output_type: patch.output_type }),
      ...("from_client" in patch && { from_client: patch.from_client }),
      ...("client_permission" in patch && {
        client_permission: patch.client_permission,
      }),
    })
    .eq("task_id", taskId)
    .select("task_id")
  if (error || !data?.length) return { success: false, error: t("errSave") }
  return { success: true }
}

/** The rubric on a card: everyone else on it gets the result. */
export async function saveBriefScore(
  taskId: string,
  scores: RubricScores,
  note: string,
): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me?.staff) return { success: false, error: t("errStaffOnly") }
  const given = RUBRIC_CRITERIA.map((c) => [c.key, scores[c.key]] as const)
  if (given.some(([, score]) => score !== null && !isKpiScore(score)))
    return { success: false, error: t("errScores") }
  const { data, error } = await me.supabase
    .from("kpi_briefs")
    .update({
      ...Object.fromEntries(given),
      note: note.trim().slice(0, MAX_NOTE) || null,
    })
    .eq("task_id", taskId)
    .select("task_id")
  if (error || !data?.length) {
    // 22023: not in review, or nobody else on it. Said in the database.
    return {
      success: false,
      error: t(error?.code === "22023" ? "errBriefScore" : "errSave"),
    }
  }
  return { success: true }
}
