"use server"

import { jakartaDay, todayJakarta } from "@/entities/performance/lib/kpi-phases"
import {
  availableDays,
  averageScore,
  isKpiRole,
  isKpiScore,
  isMonth,
  KPI_DEFINITIONS,
  KPI_MODES,
  kpiRoleOf,
  MONTHLY_KPI_START,
  monthResult,
  monthsOf,
  quarterOfMonth,
  splitIsValid,
  usesMonthlyKpi,
  weeksOf,
  type KpiDefinition,
  type KpiMode,
  type KpiRole,
  type MonthResult,
} from "@/entities/performance/lib/kpi-monthly"
import { createClient } from "@/shared/api/supabase/server"
import { accessLevel, type AccessLevel } from "@/shared/config/access"
import { getT } from "@/shared/i18n/server"
import { idHolidaysBetween } from "@/shared/lib/id-holidays"
import { resolveEffectiveUserId } from "@/shared/lib/impersonation-server"
import { revalidatePath } from "next/cache"

/**
 * The monthly KPI (from January 2027): reading months, filling in the days
 * per mode, scoring, publishing. The rules are in entities/performance/lib/
 * kpi-monthly.ts, the tables in migrations/kpi_monthly.sql. The quarters
 * before it stay in kpi-actions.ts.
 */

type Result<T> = { success: true; data: T } | { success: false; error: string }
type Saved = { success: boolean; error?: string }

export type MonthlyPerson = {
  id: string
  full_name: string | null
  avatar_url: string | null
  job_title: string | null
}

export type MonthItem = {
  mode: KpiMode
  key: string
  weight: number
  /** Message keys; null for a KPI that has since left the list. */
  label: KpiDefinition["label"] | null
  target: KpiDefinition["target"] | null
  score: number | null
  note: string | null
}

export type MonthKpi = {
  month: string
  /** The month has begun, so it can be filled in. */
  started: boolean
  role: KpiRole | null
  publishedAt: string | null
  projectDays: number
  internalDays: number
  /** Weeks whose days aren't filled in, or no longer match (new leave). */
  weeksMissing: number
  items: MonthItem[]
  attitude: number | null
  attitudeNote: string | null
  result: MonthResult
}

export type MonthlyKpi = {
  employee: MonthlyPerson
  months: MonthKpi[]
  /** Stakeholders: the quarter's 360 result, to help score the attitude. */
  review360: number | null
}

export type MonthlyTeamRow = MonthlyPerson & {
  role: KpiRole | null
  months: { month: string; final: number | null; published: boolean }[]
  /** Published months only. */
  average: number | null
}

export type DayWeek = {
  start: string
  end: string
  /** Working days this person has (holidays, leave, joining taken off). */
  available: number
  projectDays: number | null
  internalDays: number | null
  /** Filled in for another number of days than there are now. */
  stale: boolean
  started: boolean
}

export type DayRow = MonthlyPerson & {
  weeks: DayWeek[]
  published: boolean
  /** The viewer's own row: someone else fills it in. */
  own: boolean
}

type Supabase = Awaited<ReturnType<typeof createClient>>
type ProfileRow = MonthlyPerson & {
  kpi_role: string | null
  join_date: string | null
}

const PROFILE_SELECT =
  "id, full_name, avatar_url, job_title, kpi_role, join_date"

/** Who is asking: the effective (impersonated) user and their level. */
async function viewer() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const id = await resolveEffectiveUserId(supabase, user.id, user.email)
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, job_title")
    .eq("id", id)
    .maybeSingle()
  if (!profile) return null
  const level: AccessLevel = accessLevel(profile)
  return { supabase, id: profile.id, level, staff: level === "stakeholder" }
}

// --- loading --------------------------------------------------------------------

const PAGE = 1000

/** Every row of a query: PostgREST stops at 1000 (a year of team scores). */
async function allRows<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
) {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    const got = (data ?? []) as T[]
    rows.push(...got)
    if (got.length < PAGE) return rows
  }
}

function groupBy<T>(rows: T[], key: (row: T) => string) {
  const map = new Map<string, T[]>()
  for (const row of rows) {
    const k = key(row)
    const list = map.get(k)
    if (list) list.push(row)
    else map.set(k, [row])
  }
  return map
}

const WFH_TYPES = new Set(["WFH", "Work From Home"])

/**
 * What takes working days off between two days: public holidays, the
 * office's own ("Company Holiday" events, which is also how a cuti bersama
 * becomes a day off), and approved leave. WFH is a working day.
 */
async function daysOff(
  supabase: Supabase,
  userIds: string[],
  from: string,
  to: string,
) {
  type Leave = {
    user_id: string
    leave_type: string
    start_date: string
    end_date: string
  }
  type Holiday = { start_at: string; end_at: string }
  const [leave, office] = await Promise.all([
    allRows<Leave>((a, b) =>
      supabase
        .from("leave_requests")
        .select("user_id, leave_type, start_date, end_date")
        .eq("status", "approved")
        .in("user_id", userIds)
        .lte("start_date", to)
        .gte("end_date", from)
        .order("id")
        .range(a, b),
    ),
    allRows<Holiday>((a, b) =>
      supabase
        .from("calendar_events")
        .select("start_at, end_at")
        .eq("event_type", "Company Holiday")
        .lte("start_at", `${to}T23:59:59+07:00`)
        .gte("end_at", `${from}T00:00:00+07:00`)
        .order("id")
        .range(a, b),
    ),
  ])
  const holidays = new Set(
    idHolidaysBetween(from, to)
      .filter((h) => h.kind === "nasional")
      .map((h) => h.date),
  )
  for (const h of office) {
    const last = jakartaDay(h.end_at)
    for (
      let day = jakartaDay(h.start_at);
      day <= last && day <= to;
      day = new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10)
    )
      holidays.add(day)
  }
  const leaveByUser = groupBy(
    leave.filter((l) => !WFH_TYPES.has(l.leave_type)),
    (l) => l.user_id,
  )
  return {
    holidays,
    leaveOf: (userId: string) =>
      (leaveByUser.get(userId) ?? []).map((l) => ({
        start: l.start_date.slice(0, 10),
        end: l.end_date.slice(0, 10),
      })),
  }
}

type AllocationRow = {
  user_id: string
  week_start: string
  month: string
  project_days: number
  internal_days: number
}

function allocationsFor(
  supabase: Supabase,
  userIds: string[],
  months: string[],
) {
  return allRows<AllocationRow>((a, b) =>
    supabase
      .from("kpi_day_allocations")
      .select("user_id, week_start, month, project_days, internal_days")
      .in("month", months)
      .in("user_id", userIds)
      .order("user_id")
      .order("week_start")
      .range(a, b),
  )
}

const monthEnd = (month: string) =>
  jakartaDay(
    new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)),
  )

type ReviewRow = {
  user_id: string
  month: string
  kpi_role: string
  attitude_score: number | null
  attitude_note: string | null
  final_score: number | null
  published_at: string | null
}
type ScoreRow = {
  user_id: string
  month: string
  mode: KpiMode
  kpi_key: string
  weight: number
  score: number | null
  note: string | null
}

/** These people's months, with drafts where the viewer may read them. */
async function loadMonths(
  supabase: Supabase,
  people: ProfileRow[],
  months: string[],
): Promise<Map<string, MonthKpi[]>> {
  const ids = people.map((p) => p.id)
  if (ids.length === 0) return new Map()
  const [allocations, reviews, scores, off] = await Promise.all([
    allocationsFor(supabase, ids, months),
    allRows<ReviewRow>((a, b) =>
      supabase
        .from("kpi_month_reviews")
        .select(
          "user_id, month, kpi_role, attitude_score, attitude_note, final_score, published_at",
        )
        .in("month", months)
        .in("user_id", ids)
        .order("user_id")
        .order("month")
        .range(a, b),
    ),
    allRows<ScoreRow>((a, b) =>
      supabase
        .from("kpi_month_scores")
        .select("user_id, month, mode, kpi_key, weight, score, note")
        .in("month", months)
        .in("user_id", ids)
        .order("user_id")
        .order("month")
        .order("mode")
        .order("kpi_key")
        .range(a, b),
    ),
    daysOff(
      supabase,
      ids,
      `${months[0]}-01`,
      monthEnd(months[months.length - 1]),
    ),
  ])
  const key = (r: { user_id: string; month: string }) =>
    `${r.user_id}:${r.month}`
  const allocationsBy = groupBy(allocations, key)
  const reviewBy = new Map(reviews.map((r) => [key(r), r]))
  const scoresBy = groupBy(scores, key)
  const thisMonth = todayJakarta().slice(0, 7)

  return new Map(
    people.map((person) => [
      person.id,
      months.map((month) =>
        buildMonth({
          person,
          month,
          started: month <= thisMonth,
          review: reviewBy.get(`${person.id}:${month}`) ?? null,
          scores: scoresBy.get(`${person.id}:${month}`) ?? [],
          allocations: allocationsBy.get(`${person.id}:${month}`) ?? [],
          holidays: off.holidays,
          leave: off.leaveOf(person.id),
        }),
      ),
    ]),
  )
}

function buildMonth({
  person,
  month,
  started,
  review,
  scores,
  allocations,
  holidays,
  leave,
}: {
  person: ProfileRow
  month: string
  started: boolean
  review: ReviewRow | null
  scores: ScoreRow[]
  allocations: AllocationRow[]
  holidays: Set<string>
  leave: { start: string; end: string }[]
}): MonthKpi {
  const published = Boolean(review?.published_at)
  // A published month keeps the role and KPIs it was scored on; a draft
  // follows the person's current role.
  const role =
    published && isKpiRole(review?.kpi_role)
      ? review.kpi_role
      : kpiRoleOf(person)
  const saved = review && review.kpi_role === role ? scores : []

  const items: MonthItem[] = role
    ? KPI_MODES.flatMap((mode) => {
        const defs = KPI_DEFINITIONS[role][mode]
        const rows = saved.filter((s) => s.mode === mode)
        const known = defs
          .map((d) => ({ d, row: rows.find((r) => r.kpi_key === d.key) }))
          .filter(({ row }) => !published || row)
          .map(({ d, row }) => ({
            mode,
            key: d.key,
            weight: published && row ? row.weight : d.weight,
            label: d.label,
            target: d.target,
            score: row?.score ?? null,
            note: row?.note ?? null,
          }))
        const gone = published
          ? rows
              .filter((r) => !defs.some((d) => d.key === r.kpi_key))
              .map((r) => ({
                mode,
                key: r.kpi_key,
                weight: r.weight,
                label: null,
                target: null,
                score: r.score,
                note: r.note,
              }))
          : []
        return [...known, ...gone]
      })
    : []

  const byWeek = new Map(allocations.map((a) => [a.week_start, a]))
  let projectDays = 0
  let internalDays = 0
  let weeksMissing = 0
  for (const week of weeksOf(month)) {
    const row = byWeek.get(week.start)
    // Closed with the days it had, whatever leave was added since.
    const available = published
      ? null
      : availableDays(week, { holidays, leave, joinDate: person.join_date })
    if (available === 0) continue
    const project = Number(row?.project_days ?? 0)
    const internal = Number(row?.internal_days ?? 0)
    projectDays += project
    internalDays += internal
    if (available !== null && project + internal !== available)
      weeksMissing += 1
  }

  const attitude = review?.attitude_score ?? null
  const result = monthResult({ projectDays, internalDays, items, attitude })
  return {
    month,
    started,
    role,
    publishedAt: review?.published_at ?? null,
    projectDays,
    internalDays,
    weeksMissing,
    items,
    attitude,
    attitudeNote: review?.attitude_note ?? null,
    result: published
      ? { ...result, final: Number(review?.final_score), gaps: [] }
      : result,
  }
}

/** What an employee sees of a month that isn't published: the KPIs, no
 *  scores. RLS already hides drafts; this also covers "view as". */
function withoutDraft(month: MonthKpi): MonthKpi {
  if (month.publishedAt) return month
  const items = month.items.map((i) => ({ ...i, score: null, note: null }))
  return {
    ...month,
    items,
    attitude: null,
    attitudeNote: null,
    result: monthResult({
      projectDays: month.projectDays,
      internalDays: month.internalDays,
      items,
      attitude: null,
    }),
  }
}

async function review360Of(
  supabase: Supabase,
  userId: string,
  quarter: string,
) {
  const { data } = await supabase
    .from("performance_summaries")
    .select("overall_percentage, review_cycles!inner(quarter)")
    .eq("review_cycles.quarter", quarter)
    .eq("reviewee_id", userId)
  const scores = ((data ?? []) as { overall_percentage: number | null }[])
    .map((s) => s.overall_percentage)
    .filter((s): s is number => s !== null)
  return averageScore(scores.map(Number))
}

async function employees(supabase: Supabase) {
  return allRows<ProfileRow>((a, b) =>
    supabase
      .from("profiles")
      .select(PROFILE_SELECT)
      .eq("role", "employee")
      .order("full_name")
      .order("id")
      .range(a, b),
  )
}

const personOf = (p: ProfileRow): MonthlyPerson => ({
  id: p.id,
  full_name: p.full_name,
  avatar_url: p.avatar_url,
  job_title: p.job_title,
})

const publishedFinals = (months: MonthKpi[]) =>
  months.map((m) => (m.publishedAt ? m.result.final : null))

function teamRow(person: ProfileRow, months: MonthKpi[]): MonthlyTeamRow {
  return {
    ...personOf(person),
    role: kpiRoleOf(person),
    months: months.map((m) => ({
      month: m.month,
      final: m.result.final,
      published: Boolean(m.publishedAt),
    })),
    average: averageScore(publishedFinals(months)),
  }
}

// --- reads ----------------------------------------------------------------------

/** One person's months in a scope: themselves, or anyone for stakeholders. */
export async function getMonthlyKpi(
  userId: string,
  scope: string,
): Promise<Result<MonthlyKpi>> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me) return { success: false, error: t("errLogin") }
  if (userId !== me.id && !me.staff)
    return { success: false, error: t("errAccess") }
  if (!usesMonthlyKpi(scope)) return { success: false, error: t("loadFailed") }
  try {
    const { data: person } = await me.supabase
      .from("profiles")
      .select(PROFILE_SELECT)
      .eq("id", userId)
      .maybeSingle()
    if (!person) return { success: false, error: t("errMember") }
    const [loaded, review360] = await Promise.all([
      loadMonths(me.supabase, [person as ProfileRow], monthsOf(scope)),
      me.staff && !scope.endsWith("All")
        ? review360Of(me.supabase, userId, scope)
        : null,
    ])
    const months = loaded.get(userId) ?? []
    return {
      success: true,
      data: {
        employee: personOf(person as ProfileRow),
        months: me.staff ? months : months.map(withoutDraft),
        review360,
      },
    }
  } catch (error) {
    console.error("Monthly KPI failed", error)
    return { success: false, error: t("loadFailed") }
  }
}

/** Everyone's months in a scope (stakeholders only). */
export async function getMonthlyTeam(
  scope: string,
): Promise<Result<MonthlyTeamRow[]>> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me) return { success: false, error: t("errLogin") }
  if (!me.staff) return { success: false, error: t("errAccess") }
  if (!usesMonthlyKpi(scope)) return { success: false, error: t("loadFailed") }
  try {
    const people = await employees(me.supabase)
    const loaded = await loadMonths(me.supabase, people, monthsOf(scope))
    return {
      success: true,
      data: people.map((p) => teamRow(p, loaded.get(p.id) ?? [])),
    }
  } catch (error) {
    console.error("Monthly team KPI failed", error)
    return { success: false, error: t("loadFailed") }
  }
}

/**
 * The team in the latest quarter with a published score, from `current`
 * back up to three quarters. Null when there is none yet (or the viewer
 * isn't a stakeholder), so the dashboard falls back to the old score.
 */
export async function getLatestMonthlyTeam(
  current: string,
): Promise<{ quarter: string; rows: MonthlyTeamRow[] } | null> {
  if (!usesMonthlyKpi(current) || current.endsWith("All")) return null
  const me = await viewer()
  if (!me?.staff) return null
  const quarters: string[] = []
  let [year, q] = current.split("-Q").map(Number)
  while (quarters.length < 4 && usesMonthlyKpi(`${year}-Q${q}`)) {
    quarters.push(`${year}-Q${q}`)
    q -= 1
    if (q === 0) {
      q = 4
      year -= 1
    }
  }
  try {
    const people = await employees(me.supabase)
    const loaded = await loadMonths(
      me.supabase,
      people,
      [...quarters].reverse().flatMap(monthsOf),
    )
    for (const quarter of quarters) {
      const rows = people.map((p) =>
        teamRow(
          p,
          (loaded.get(p.id) ?? []).filter(
            (m) => quarterOfMonth(m.month) === quarter,
          ),
        ),
      )
      if (rows.some((r) => r.average !== null)) return { quarter, rows }
    }
  } catch (error) {
    console.error("Latest monthly KPI failed", error)
  }
  return null
}

/** Project / internal days per week for everyone (PMs and stakeholders). */
export async function getDayAllocations(
  month: string,
): Promise<Result<DayRow[]>> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me) return { success: false, error: t("errLogin") }
  if (me.level === "employee")
    return { success: false, error: t("errDaysAccess") }
  if (!isMonth(month) || month < MONTHLY_KPI_START)
    return { success: false, error: t("loadFailed") }
  try {
    const { supabase } = me
    const people = (await employees(supabase)).filter((p) => kpiRoleOf(p))
    const ids = people.map((p) => p.id)
    if (ids.length === 0) return { success: true, data: [] }
    const [allocations, off, closed] = await Promise.all([
      allocationsFor(supabase, ids, [month]),
      daysOff(supabase, ids, `${month}-01`, monthEnd(month)),
      supabase.rpc("kpi_published_users", { p_month: month }),
    ])
    if (closed.error) throw new Error(closed.error.message)
    const published = new Set(closed.data ?? [])
    const byWeek = new Map(
      allocations.map((a) => [`${a.user_id}:${a.week_start}`, a]),
    )
    const today = todayJakarta()
    const weeks = weeksOf(month)
    return {
      success: true,
      data: people.map((p) => ({
        ...personOf(p),
        own: p.id === me.id,
        published: published.has(p.id),
        weeks: weeks.map((w) => {
          const row = byWeek.get(`${p.id}:${w.start}`)
          const available = availableDays(w, {
            holidays: off.holidays,
            leave: off.leaveOf(p.id),
            joinDate: p.join_date,
          })
          const project = row ? Number(row.project_days) : null
          const internal = row ? Number(row.internal_days) : null
          return {
            start: w.start,
            end: w.end,
            available,
            projectDays: project,
            internalDays: internal,
            stale:
              project !== null &&
              internal !== null &&
              available > 0 &&
              project + internal !== available,
            started: w.start <= today,
          }
        }),
      })),
    }
  } catch (error) {
    console.error("Day allocations failed", error)
    return { success: false, error: t("loadFailed") }
  }
}

// --- writes ---------------------------------------------------------------------

/** One week's project days; the rest of its working days become internal.
 *  `null` empties the week. */
export async function saveDayAllocation(
  userId: string,
  weekStart: string,
  projectDays: number | null,
): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me) return { success: false, error: t("errLogin") }
  if (me.level === "employee")
    return { success: false, error: t("errDaysAccess") }
  if (userId === me.id) return { success: false, error: t("errOwnDays") }
  const month = weekStart.slice(0, 7)
  const week = isMonth(month)
    ? weeksOf(month).find((w) => w.start === weekStart)
    : undefined
  if (!week || month < MONTHLY_KPI_START || week.start > todayJakarta())
    return { success: false, error: t("errWeek") }
  const { supabase } = me

  if (projectDays === null) {
    const { error } = await supabase
      .from("kpi_day_allocations")
      .delete()
      .eq("user_id", userId)
      .eq("week_start", weekStart)
    if (error) return { success: false, error: t("errSave") }
    return { success: true }
  }

  try {
    const { data: person } = await supabase
      .from("profiles")
      .select("id, join_date")
      .eq("id", userId)
      .maybeSingle()
    if (!person) return { success: false, error: t("errMember") }
    const off = await daysOff(supabase, [userId], week.start, week.end)
    const available = availableDays(week, {
      holidays: off.holidays,
      leave: off.leaveOf(userId),
      joinDate: person.join_date,
    })
    if (!splitIsValid(projectDays, available - projectDays, available))
      return { success: false, error: t("errSplit", { n: available }) }
    const { error } = await supabase.from("kpi_day_allocations").upsert(
      {
        user_id: userId,
        week_start: weekStart,
        month,
        project_days: projectDays,
        internal_days: available - projectDays,
        updated_by: me.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,week_start" },
    )
    if (error) {
      // 42501: the month was published in the meantime.
      return {
        success: false,
        error: t(error.code === "42501" ? "errPublished" : "errSave"),
      }
    }
    return { success: true }
  } catch (error) {
    console.error("Saving a week failed", error)
    return { success: false, error: t("errSave") }
  }
}

/** Saves a month's scores as a draft (stakeholders only). */
export async function saveMonthlyScores(input: {
  userId: string
  month: string
  attitude: number | null
  attitudeNote: string
  scores: {
    mode: KpiMode
    key: string
    score: number | null
    note: string
  }[]
}): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me?.staff || input.userId === me.id)
    return { success: false, error: t("errStaffOnly") }
  if (
    !isMonth(input.month) ||
    input.month < MONTHLY_KPI_START ||
    input.month > todayJakarta().slice(0, 7)
  )
    return { success: false, error: t("errSave") }
  const given = [input.attitude, ...input.scores.map((s) => s.score)]
  if (given.some((s) => s !== null && !isKpiScore(s)))
    return { success: false, error: t("errScores") }

  const { data: person } = await me.supabase
    .from("profiles")
    .select("kpi_role, job_title")
    .eq("id", input.userId)
    .maybeSingle()
  if (!person) return { success: false, error: t("errMember") }
  const role = kpiRoleOf(person)
  if (!role) return { success: false, error: t("errNoRole") }

  // The list and the weights come from the definitions, not the form.
  const rows = KPI_MODES.flatMap((mode) =>
    KPI_DEFINITIONS[role][mode].map((d) => {
      const s = input.scores.find((x) => x.mode === mode && x.key === d.key)
      return {
        mode,
        key: d.key,
        weight: d.weight,
        score: s?.score ?? null,
        note: s?.note.trim() || null,
      }
    }),
  )
  const { error } = await me.supabase.rpc("save_kpi_month", {
    p_user_id: input.userId,
    p_month: input.month,
    p_role: role,
    p_attitude: input.attitude,
    p_attitude_note: input.attitudeNote,
    p_scores: rows,
  })
  if (error) {
    console.error("Saving monthly scores failed", error)
    // 55000: published by someone else while this form was open.
    return {
      success: false,
      error: t(error.code === "55000" ? "errPublished" : "errSave"),
    }
  }
  return { success: true }
}

/** Publishes a complete month: the employee sees it and is notified. */
export async function publishMonthlyScore(
  userId: string,
  month: string,
): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me?.staff || userId === me.id)
    return { success: false, error: t("errStaffOnly") }
  if (!isMonth(month) || month < MONTHLY_KPI_START)
    return { success: false, error: t("errSave") }
  try {
    const { data: person } = await me.supabase
      .from("profiles")
      .select(PROFILE_SELECT)
      .eq("id", userId)
      .maybeSingle()
    if (!person) return { success: false, error: t("errMember") }
    const loaded = await loadMonths(
      me.supabase,
      [person as ProfileRow],
      [month],
    )
    const kpi = loaded.get(userId)?.[0]
    if (kpi?.publishedAt) return { success: false, error: t("errPublished") }
    if (!kpi || kpi.weeksMissing > 0 || kpi.result.final === null)
      return { success: false, error: t("errNotReady") }

    const { data, error } = await me.supabase
      .from("kpi_month_reviews")
      .update({
        final_score: kpi.result.final,
        published_at: new Date().toISOString(),
        published_by: me.id,
      })
      .eq("user_id", userId)
      .eq("month", month)
      .is("published_at", null)
      .select("user_id")
    if (error || !data?.length) return { success: false, error: t("errSave") }
    revalidatePath("/dashboard")
    return { success: true }
  } catch (error) {
    console.error("Publishing a month failed", error)
    return { success: false, error: t("errSave") }
  }
}

/** Takes a published month back so it can be changed. */
export async function withdrawMonthlyScore(
  userId: string,
  month: string,
): Promise<Saved> {
  const [me, t] = await Promise.all([viewer(), getT("kpi")])
  if (!me?.staff || userId === me.id)
    return { success: false, error: t("errStaffOnly") }
  const { data, error } = await me.supabase
    .from("kpi_month_reviews")
    .update({ final_score: null, published_at: null, published_by: null })
    .eq("user_id", userId)
    .eq("month", month)
    .select("user_id")
  if (error || !data?.length) return { success: false, error: t("errSave") }
  revalidatePath("/dashboard")
  return { success: true }
}
