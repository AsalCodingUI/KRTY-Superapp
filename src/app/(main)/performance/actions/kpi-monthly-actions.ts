"use server"

import { jakartaDay, todayJakarta } from "@/entities/performance/lib/kpi-phases"
import {
  addWorkingDays,
  availableDays,
  averageScore,
  quarterScore,
  bonusesAreValid,
  DISPUTE_DAYS,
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
  shiftDay,
  otherIsValid,
  splitIsValid,
  usesMonthlyKpi,
  weeksOf,
  type KpiDefinition,
  type KpiMode,
  type KpiRole,
  type MonthResult,
} from "@/entities/performance/lib/kpi-monthly"
import {
  briefDays,
  type InternalBrief,
} from "@/entities/performance/lib/kpi-internal"
import { getT } from "@/shared/i18n/server"
import { revalidatePath } from "next/cache"
import type { Delay, Dispute, WorkReview } from "./kpi-inputs-actions"
import {
  allRows,
  daysOff,
  employees,
  groupBy,
  monthEnd,
  personOf,
  PROFILE_SELECT,
  viewer,
  type ProfileRow,
  type Supabase,
} from "./kpi-server"
import { loadInputs, type Bonus } from "./kpi-inputs-server"

/**
 * The monthly KPI (from January 2027): reading months, filling in the days
 * per mode, scoring, publishing. The rules are in entities/performance/lib/
 * kpi-monthly.ts, the tables in migrations/kpi_monthly.sql. What the scores
 * are based on is in kpi-inputs-actions.ts, the quarters before it in
 * kpi-actions.ts.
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
  /** Not scored this month: no days were left for briefs. */
  skipped?: boolean
  /** The person's own assessment, to compare. */
  self: number | null
  selfNote: string | null
}

export type MonthKpi = {
  month: string
  /** The month has begun, so it can be filled in. */
  started: boolean
  role: KpiRole | null
  publishedAt: string | null
  projectDays: number
  internalDays: number
  /** The internal days that went to other tasks than briefs. */
  otherDays: number
  /** Weeks whose days aren't filled in, or no longer match (new leave). */
  weeksMissing: number
  /** They worked (or will) this month, so it gets a score. */
  scored: boolean
  items: MonthItem[]
  attitude: number | null
  attitudeNote: string | null
  bonuses: Bonus[]
  /** Last day the score can be contested (yyyy-mm-dd); null until it's out. */
  disputeUntil: string | null
  result: MonthResult
}

export type QuarterKpi = {
  quarter: string
  /** The average of its published months. */
  months: number | null
  /** The 360 average (1–5); null until it's processed. */
  review360: number | null
  score: number | null
  /** Some of its months aren't published yet, so the score can still move. */
  provisional: boolean
}

export type MonthlyKpi = {
  employee: MonthlyPerson
  months: MonthKpi[]
  quarters: QuarterKpi[]
  /** What the scores are based on (a quarter only, not a year). */
  works: WorkReview[]
  /** Their cards on the KPI board: unfinished, or scored in this period. */
  briefs: InternalBrief[]
  delays: Delay[]
  disputes: Dispute[]
}

export type MonthlyTeamRow = MonthlyPerson & {
  role: KpiRole | null
  months: { month: string; final: number | null; published: boolean }[]
  quarters: QuarterKpi[]
  /** The quarter's score, or a year's average of its quarters. */
  average: number | null
  /** Months whose score they contest, still to be answered. */
  disputes: string[]
}

export type DayWeek = {
  start: string
  end: string
  /** Working days this person has (holidays, leave, joining taken off). */
  available: number
  /** Weekdays that aren't: holidays, leave, before joining. */
  off: number
  projectDays: number | null
  internalDays: number | null
  /** Of the internal days: on other tasks than briefs. */
  otherDays: number
  /** Filled in for another number of days than there are now. */
  stale: boolean
  started: boolean
}

export type DayRow = MonthlyPerson & {
  weeks: DayWeek[]
  /** Client projects they were on this month, to help fill it in. */
  projects: string[]
  published: boolean
  /** The viewer's own row: someone else fills it in. */
  own: boolean
}

type AllocationRow = {
  user_id: string
  week_start: string
  month: string
  project_days: number
  internal_days: number
  other_days: number
}

function allocationsFor(
  supabase: Supabase,
  userIds: string[],
  months: string[],
) {
  return allRows<AllocationRow>((a, b) =>
    supabase
      .from("kpi_day_allocations")
      .select(
        "user_id, week_start, month, project_days, internal_days, other_days",
      )
      .in("month", months)
      .in("user_id", userIds)
      .order("user_id")
      .order("week_start")
      .range(a, b),
  )
}

type ReviewRow = {
  user_id: string
  month: string
  kpi_role: string
  attitude_score: number | null
  attitude_note: string | null
  final_score: number | null
  published_at: string | null
  dispute_until: string | null
}
type BonusRow = Bonus & { user_id: string; month: string }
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
  const [allocations, reviews, scores, bonuses, off] = await Promise.all([
    allocationsFor(supabase, ids, months),
    allRows<ReviewRow>((a, b) =>
      supabase
        .from("kpi_month_reviews")
        .select(
          "user_id, month, kpi_role, attitude_score, attitude_note, final_score, published_at, dispute_until",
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
    allRows<BonusRow>((a, b) =>
      supabase
        .from("kpi_bonuses")
        .select("user_id, month, points, reason")
        .in("month", months)
        .in("user_id", ids)
        .order("user_id")
        .order("month")
        .order("position")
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
  const bonusesBy = groupBy(bonuses, key)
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
          bonuses: (bonusesBy.get(`${person.id}:${month}`) ?? []).map((b) => ({
            points: b.points,
            reason: b.reason,
          })),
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
  bonuses,
  allocations,
  holidays,
  leave,
}: {
  person: ProfileRow
  month: string
  started: boolean
  review: ReviewRow | null
  scores: ScoreRow[]
  bonuses: Bonus[]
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

  const loaded: MonthItem[] = role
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
            self: null,
            selfNote: null,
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
                self: null,
                selfNote: null,
              }))
          : []
        return [...known, ...gone]
      })
    : []

  const byWeek = new Map(allocations.map((a) => [a.week_start, a]))
  let projectDays = 0
  let internalDays = 0
  let otherDays = 0
  let weeksMissing = 0
  let scored = published
  for (const week of weeksOf(month)) {
    const row = byWeek.get(week.start)
    // Closed with the days it had, whatever leave was added since.
    const available = published
      ? null
      : availableDays(week, { holidays, leave, joinDate: person.join_date })
    if (available === 0) continue
    scored = true
    const project = Number(row?.project_days ?? 0)
    const internal = Number(row?.internal_days ?? 0)
    projectDays += project
    internalDays += internal
    otherDays += Number(row?.other_days ?? 0)
    if (available !== null && project + internal !== available)
      weeksMissing += 1
  }

  // All internal days went to other tasks: there was no target to reach, so
  // the output isn't scored and its weight goes to the other KPIs.
  const noBriefDays =
    weeksMissing === 0 &&
    internalDays > 0 &&
    briefDays({ internalDays, otherDays }) === 0
  const items = loaded.map((i) =>
    noBriefDays && i.mode === "internal" && i.key === "output"
      ? { ...i, score: null, skipped: true }
      : i,
  )

  const attitude = review?.attitude_score ?? null
  const result = monthResult({
    projectDays,
    internalDays,
    items,
    attitude,
    bonus: bonuses.reduce((sum, b) => sum + b.points, 0),
  })
  return {
    month,
    started,
    role,
    publishedAt: review?.published_at ?? null,
    projectDays,
    internalDays,
    otherDays,
    weeksMissing,
    scored,
    items,
    attitude,
    attitudeNote: review?.attitude_note ?? null,
    bonuses,
    disputeUntil: published
      ? // Published before the date was kept: a week, like the database.
        (review?.dispute_until ??
        shiftDay(jakartaDay(String(review?.published_at)), 7))
      : null,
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
    bonuses: [],
    result: monthResult({
      projectDays: month.projectDays,
      internalDays: month.internalDays,
      items,
      attitude: null,
    }),
  }
}

/** The 360 averages (1–5) per person and quarter, once processed. */
async function reviews360(
  supabase: Supabase,
  quarters: string[],
  userId?: string,
) {
  let query = supabase
    .from("performance_summaries")
    .select("reviewee_id, overall_score, review_cycles!inner(quarter)")
    .in("review_cycles.quarter", quarters)
  if (userId) query = query.eq("reviewee_id", userId)
  const { data, error } = await query
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as unknown as {
    reviewee_id: string
    overall_score: number | null
    review_cycles: { quarter: string }
  }[]
  const scores = new Map(
    rows.flatMap((r) =>
      r.overall_score === null
        ? []
        : [
            [
              `${r.reviewee_id}:${r.review_cycles.quarter}`,
              Number(r.overall_score),
            ] as const,
          ],
    ),
  )
  return (id: string, quarter: string) => scores.get(`${id}:${quarter}`) ?? null
}

const quartersIn = (months: string[]) => [
  ...new Set(months.map(quarterOfMonth)),
]

/** The scores per quarter of these months. */
function quartersOf(
  userId: string,
  months: MonthKpi[],
  reviewOf: Awaited<ReturnType<typeof reviews360>>,
): QuarterKpi[] {
  return quartersIn(months.map((m) => m.month)).map((quarter) => {
    const own = months.filter((m) => quarterOfMonth(m.month) === quarter)
    const finals = publishedFinals(own)
    const review360 = reviewOf(userId, quarter)
    return {
      quarter,
      months: averageScore(finals),
      review360,
      score: quarterScore(finals, review360),
      provisional:
        finals.some((n) => n !== null) &&
        own.some((m) => m.scored && !m.publishedAt),
    }
  })
}

const publishedFinals = (months: MonthKpi[]) =>
  months.map((m) => (m.publishedAt ? m.result.final : null))

function teamRow(
  person: ProfileRow,
  months: MonthKpi[],
  reviewOf: Awaited<ReturnType<typeof reviews360>>,
  disputes: string[] = [],
): MonthlyTeamRow {
  const quarters = quartersOf(person.id, months, reviewOf)
  return {
    ...personOf(person),
    role: kpiRoleOf(person),
    months: months.map((m) => ({
      month: m.month,
      final: m.result.final,
      published: Boolean(m.publishedAt),
    })),
    quarters,
    average: averageScore(quarters.map((q) => q.score)),
    disputes,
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
    const year = scope.endsWith("All")
    const [loaded, reviewOf, inputs] = await Promise.all([
      loadMonths(me.supabase, [person as ProfileRow], monthsOf(scope)),
      reviews360(me.supabase, quartersIn(monthsOf(scope)), userId),
      year ? null : loadInputs(me.supabase, userId, monthsOf(scope)),
    ])
    const months = (loaded.get(userId) ?? [])
      .map((m) => (me.staff ? m : withoutDraft(m)))
      .map((m) => ({
        ...m,
        items: m.items.map((item) => {
          const own = inputs?.selfScores.find(
            (s) =>
              s.month === m.month &&
              s.mode === item.mode &&
              s.kpi_key === item.key,
          )
          return {
            ...item,
            self: own?.score ?? null,
            selfNote: own?.note ?? null,
          }
        }),
      }))
    return {
      success: true,
      data: {
        employee: personOf(person as ProfileRow),
        months,
        quarters: quartersOf(userId, months, reviewOf),
        works: inputs?.works ?? [],
        briefs: inputs?.briefs ?? [],
        delays: inputs?.delays ?? [],
        disputes: inputs?.disputes ?? [],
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
    const [loaded, open, reviewOf] = await Promise.all([
      loadMonths(me.supabase, people, monthsOf(scope)),
      me.supabase
        .from("kpi_disputes")
        .select("user_id, month")
        .eq("status", "open")
        .in("month", monthsOf(scope)),
      reviews360(me.supabase, quartersIn(monthsOf(scope))),
    ])
    if (open.error) throw new Error(open.error.message)
    const disputes = groupBy(
      (open.data ?? []) as { user_id: string; month: string }[],
      (d) => d.user_id,
    )
    return {
      success: true,
      data: people.map((p) =>
        teamRow(
          p,
          loaded.get(p.id) ?? [],
          reviewOf,
          (disputes.get(p.id) ?? []).map((d) => d.month).sort(),
        ),
      ),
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
    const [loaded, reviewOf] = await Promise.all([
      loadMonths(
        me.supabase,
        people,
        [...quarters].reverse().flatMap(monthsOf),
      ),
      reviews360(me.supabase, quarters),
    ])
    for (const quarter of quarters) {
      const rows = people.map((p) =>
        teamRow(
          p,
          (loaded.get(p.id) ?? []).filter(
            (m) => quarterOfMonth(m.month) === quarter,
          ),
          reviewOf,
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
    const [allocations, off, closed, held] = await Promise.all([
      allocationsFor(supabase, ids, [month]),
      daysOff(supabase, ids, `${month}-01`, monthEnd(month)),
      supabase.rpc("kpi_published_users", { p_month: month }),
      supabase.rpc("kpi_projects_held", {
        p_from: `${month}-01`,
        p_to: monthEnd(month),
      }),
    ])
    if (closed.error) throw new Error(closed.error.message)
    if (held.error) throw new Error(held.error.message)
    const projects = groupBy(
      (held.data ?? []) as { user_id: string; name: string }[],
      (h) => h.user_id,
    )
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
        projects: (projects.get(p.id) ?? []).map((h) => h.name),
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
            off: w.weekdays.length - available,
            projectDays: project,
            internalDays: internal,
            otherDays: Number(row?.other_days ?? 0),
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

/** One week's project days; the rest of its working days become internal, of
 *  which `otherDays` went to other tasks than briefs. `null` empties the
 *  week. */
export async function saveDayAllocation(
  userId: string,
  weekStart: string,
  projectDays: number | null,
  otherDays = 0,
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
    if (!otherIsValid(otherDays, available - projectDays))
      return {
        success: false,
        error: t("errOther", { n: available - projectDays }),
      }
    const { error } = await supabase.from("kpi_day_allocations").upsert(
      {
        user_id: userId,
        week_start: weekStart,
        month,
        project_days: projectDays,
        internal_days: available - projectDays,
        other_days: otherDays,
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
  bonuses: Bonus[]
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
  if (!bonusesAreValid(input.bonuses))
    return { success: false, error: t("errBonus") }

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
  const { error } = await me.supabase.rpc("save_kpi_month_with_bonus", {
    p_user_id: input.userId,
    p_month: input.month,
    p_role: role,
    p_attitude: input.attitude,
    p_attitude_note: input.attitudeNote,
    p_scores: rows,
    p_bonuses: input.bonuses.map((b) => ({
      points: b.points,
      reason: b.reason.trim(),
    })),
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

    // Five working days to contest it; a month ahead covers any holidays.
    const today = todayJakarta()
    const { holidays } = await daysOff(
      me.supabase,
      [userId],
      today,
      shiftDay(today, 31),
    )
    const { data, error } = await me.supabase
      .from("kpi_month_reviews")
      .update({
        dispute_until: addWorkingDays(today, DISPUTE_DAYS, holidays),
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
    .update({
      final_score: null,
      published_at: null,
      published_by: null,
      dispute_until: null,
    })
    .eq("user_id", userId)
    .eq("month", month)
    .select("user_id")
  if (error || !data?.length) return { success: false, error: t("errSave") }
  revalidatePath("/dashboard")
  return { success: true }
}
