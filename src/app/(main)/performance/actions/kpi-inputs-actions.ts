"use server"

import {
  hasRubric,
  isKpiScore,
  isMonth,
  KPI_DEFINITIONS,
  KPI_MODES,
  kpiRoleOf,
  MONTHLY_KPI_START,
  PM_CRITERION,
  RUBRIC_CRITERIA,
  type KpiMode,
  type RubricScores,
} from "@/entities/performance/lib/kpi-monthly"
import { todayJakarta } from "@/entities/performance/lib/kpi-phases"
import { getT } from "@/shared/i18n/server"
import { revalidatePath } from "next/cache"
import { loadBriefs, loadWork } from "./kpi-inputs-server"
import type { MonthlyPerson } from "./kpi-monthly-actions"
import { employees, monthEnd, personOf, viewer } from "./kpi-server"

/**
 * What the monthly scores are based on, and what follows them: rubric
 * reviews per work, delays caused by the client, the self-assessment, and
 * contesting a score. Tables and access: migrations/kpi_monthly_inputs.sql.
 */

type Result<T> = { success: true; data: T } | { success: false; error: string }
type Saved = { success: boolean; error?: string }

export type WorkReview = RubricScores & {
  id: string
  user_id: string
  title: string
  mode: KpiMode
  project_id: string | null
  /** The project's name, where the viewer may see it. */
  project: string | null
  /** The card on the KPI board it was scored on. */
  task: { id: string; projectId: string } | null
  link: string | null
  reviewed_on: string
  /** 1–5, null until all five criteria are scored. */
  average: number | null
  note: string | null
}

export type Delay = {
  id: string
  user_id: string
  title: string
  project_id: string | null
  project: string | null
  reason: string
  days: number
  /** The missed deadline. */
  due_on: string
}

export type Dispute = {
  id: string
  month: string
  /** Which publication it's about. */
  score_published_at: string
  contested_score: number
  evidence: string
  status: "open" | "accepted" | "rejected"
  answer: string | null
  submitted_at: string
  answered_at: string | null
}

export type WorkLog = {
  works: WorkReview[]
  delays: Delay[]
  /** Everyone with a KPI role; `rubric`: their work is judged with it. */
  people: (MonthlyPerson & { rubric: boolean; own: boolean })[]
  projects: { id: string; name: string }[]
  /** Scores all criteria (stakeholders); a PM only the handover. */
  scoresAll: boolean
}

const MAX_TITLE = 200
const MAX_NOTE = 2000

/** A day in the monthly KPI that isn't still to come. */
const isPastDay = (day: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  day.slice(0, 7) >= MONTHLY_KPI_START &&
  day <= todayJakarta()

/** The month's rubric reviews and delays (PMs and stakeholders). */
export async function getWorkLog(month: string): Promise<Result<WorkLog>> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me) return { success: false, error: t("errLogin") }
  if (me.level === "employee")
    return { success: false, error: t("errWorkAccess") }
  if (!isMonth(month) || month < MONTHLY_KPI_START)
    return { success: false, error: t("loadFailed") }
  try {
    const [work, people, projects] = await Promise.all([
      loadBriefs(me.supabase, `${month}-01`).then((briefs) =>
        loadWork(me.supabase, `${month}-01`, monthEnd(month), briefs),
      ),
      employees(me.supabase),
      me.supabase.from("projects").select("id, name").order("name"),
    ])
    if (projects.error) throw new Error(projects.error.message)
    return {
      success: true,
      data: {
        ...work,
        people: people
          .filter((p) => kpiRoleOf(p))
          .map((p) => ({
            ...personOf(p),
            rubric: hasRubric(kpiRoleOf(p)),
            own: p.id === me.id,
          })),
        projects: projects.data ?? [],
        scoresAll: me.staff,
      },
    }
  } catch (error) {
    console.error("Loading the work log failed", error)
    return { success: false, error: t("loadFailed") }
  }
}

/** Adds a work's review, or changes it. A PM only scores the handover. */
export async function saveWorkReview(input: {
  id: string | null
  userId: string
  title: string
  mode: KpiMode
  projectId: string | null
  link: string
  day: string
  scores: RubricScores
  note: string
}): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me || me.level === "employee")
    return { success: false, error: t("errWorkAccess") }
  if (input.userId === me.id) return { success: false, error: t("errOwnWork") }
  const criteria = RUBRIC_CRITERIA.filter(
    (c) => me.staff || c.key === PM_CRITERION,
  ).map((c) => c.key)
  if (
    criteria.some(
      (c) => input.scores[c] !== null && !isKpiScore(input.scores[c]),
    )
  )
    return { success: false, error: t("errScores") }
  const scores = Object.fromEntries(criteria.map((c) => [c, input.scores[c]]))

  if (input.id && !me.staff) {
    const { data, error } = await me.supabase
      .from("kpi_rubric_reviews")
      .update(scores)
      .eq("id", input.id)
      .select("id")
    if (error || !data?.length) return { success: false, error: t("errSave") }
    return { success: true }
  }

  const title = input.title.trim()
  if (!title || title.length > MAX_TITLE)
    return { success: false, error: t("errTitle") }
  if (!KPI_MODES.includes(input.mode) || !isPastDay(input.day))
    return { success: false, error: t("errDay") }
  const link = input.link.trim()
  if (link && !/^https?:\/\/\S+$/i.test(link))
    return { success: false, error: t("errLink") }
  const { data: person } = await me.supabase
    .from("profiles")
    .select("kpi_role, job_title")
    .eq("id", input.userId)
    .maybeSingle()
  if (!person || !hasRubric(kpiRoleOf(person)))
    return { success: false, error: t("errMember") }

  const row = {
    user_id: input.userId,
    title,
    mode: input.mode,
    project_id: input.projectId,
    link: link || null,
    reviewed_on: input.day,
    note: input.note.trim().slice(0, MAX_NOTE) || null,
    ...scores,
  }
  const { data, error } = input.id
    ? await me.supabase
        .from("kpi_rubric_reviews")
        .update(row)
        .eq("id", input.id)
        .select("id")
    : await me.supabase.from("kpi_rubric_reviews").insert(row).select("id")
  if (error || !data?.length) {
    console.error("Saving a work review failed", error)
    return { success: false, error: t("errSave") }
  }
  return { success: true }
}

/** Stakeholders only. */
export async function deleteWorkReview(id: string): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me?.staff) return { success: false, error: t("errWorkAccess") }
  const { data, error } = await me.supabase
    .from("kpi_rubric_reviews")
    .delete()
    .eq("id", id)
    .select("id")
  if (error || !data?.length) return { success: false, error: t("errSave") }
  return { success: true }
}

/** Logs a delay caused by the client, or changes it. */
export async function saveDelay(input: {
  id: string | null
  userId: string
  title: string
  projectId: string | null
  reason: string
  days: number
  day: string
}): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me || me.level === "employee")
    return { success: false, error: t("errWorkAccess") }
  if (input.userId === me.id) return { success: false, error: t("errOwnWork") }
  const title = input.title.trim()
  const reason = input.reason.trim()
  if (!title || title.length > MAX_TITLE || !reason || reason.length > MAX_NOTE)
    return { success: false, error: t("errTitle") }
  if (!isPastDay(input.day)) return { success: false, error: t("errDay") }
  if (!Number.isInteger(input.days) || input.days < 1 || input.days > 365)
    return { success: false, error: t("errDelayDays") }
  const row = {
    user_id: input.userId,
    title,
    project_id: input.projectId,
    reason,
    days: input.days,
    due_on: input.day,
    updated_at: new Date().toISOString(),
  }
  const { data, error } = input.id
    ? await me.supabase
        .from("kpi_delay_logs")
        .update(row)
        .eq("id", input.id)
        .select("id")
    : await me.supabase.from("kpi_delay_logs").insert(row).select("id")
  if (error || !data?.length) {
    console.error("Saving a delay failed", error)
    return { success: false, error: t("errSave") }
  }
  return { success: true }
}

export async function deleteDelay(id: string): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me || me.level === "employee")
    return { success: false, error: t("errWorkAccess") }
  const { data, error } = await me.supabase
    .from("kpi_delay_logs")
    .delete()
    .eq("id", id)
    .select("id")
  if (error || !data?.length) return { success: false, error: t("errSave") }
  return { success: true }
}

/** The person's own scores for a month; closed once it's published. */
export async function saveSelfScores(
  month: string,
  scores: {
    mode: KpiMode
    key: string
    score: number | null
    note: string
  }[],
): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me) return { success: false, error: t("errLogin") }
  if (me.acting) return { success: false, error: t("errActing") }
  if (
    !isMonth(month) ||
    month < MONTHLY_KPI_START ||
    month > todayJakarta().slice(0, 7)
  )
    return { success: false, error: t("errSave") }
  if (scores.some((s) => s.score !== null && !isKpiScore(s.score)))
    return { success: false, error: t("errScores") }
  const { data: person } = await me.supabase
    .from("profiles")
    .select("kpi_role, job_title")
    .eq("id", me.id)
    .maybeSingle()
  const role = person ? kpiRoleOf(person) : null
  if (!role) return { success: false, error: t("roleUnset") }

  // Only this role's KPIs, whatever the form sent.
  const rows = KPI_MODES.flatMap((mode) =>
    KPI_DEFINITIONS[role][mode].flatMap((d) => {
      const s = scores.find((x) => x.mode === mode && x.key === d.key)
      return s
        ? [
            {
              user_id: me.id,
              month,
              mode,
              kpi_key: d.key,
              score: s.score,
              note: s.note.trim().slice(0, MAX_NOTE) || null,
              updated_at: new Date().toISOString(),
            },
          ]
        : []
    }),
  )
  if (rows.length === 0) return { success: true }
  const { error } = await me.supabase
    .from("kpi_self_scores")
    .upsert(rows, { onConflict: "user_id,month,mode,kpi_key" })
  if (error) {
    // 42501: published in the meantime.
    return {
      success: false,
      error: t(error.code === "42501" ? "errSelfClosed" : "errSave"),
    }
  }
  return { success: true }
}

/** Contests a published score, within its deadline. */
export async function submitDispute(
  month: string,
  evidence: string,
): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me) return { success: false, error: t("errLogin") }
  if (me.acting) return { success: false, error: t("errActing") }
  if (!isMonth(month) || !evidence.trim())
    return { success: false, error: t("errEvidence") }
  const { error } = await me.supabase.rpc("submit_kpi_dispute", {
    p_month: month,
    p_evidence: evidence,
  })
  if (error) {
    return {
      success: false,
      error: t(
        error.code === "55000"
          ? "errDisputeLate"
          : error.code === "23505"
            ? "errDisputeTwice"
            : "errSave",
      ),
    }
  }
  return { success: true }
}

/** Accepting takes the score back to a draft; a no needs a reason. */
export async function answerDispute(
  id: string,
  accept: boolean,
  answer: string,
): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me?.staff) return { success: false, error: t("errStaffOnly") }
  if (!accept && !answer.trim())
    return { success: false, error: t("errAnswer") }
  const { error } = await me.supabase.rpc("answer_kpi_dispute", {
    p_id: id,
    p_accept: accept,
    p_answer: answer,
  })
  if (error) {
    return {
      success: false,
      error: t(error.code === "55000" ? "errAnswered" : "errSave"),
    }
  }
  revalidatePath("/dashboard")
  return { success: true }
}
