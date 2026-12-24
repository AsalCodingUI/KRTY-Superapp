/**
 * The monthly KPI, used from January 2027 (kpi.ts scores the quarters before
 * it). Every screen computes through these helpers so the numbers agree.
 *
 * - Two modes: project (client work) and internal (no project). Each has its
 *   own KPIs per role, scored 1–5 (3 = on target), weights summing to 100.
 * - A KPI without a score isn't assessed that month: its weight goes to the
 *   others in the same mode.
 * - Work = the two modes, weighted by the days worked in each. A mode without
 *   days doesn't count.
 * - Final = 20 x (0.8 x work + 0.2 x attitude) + extra points (at most 5),
 *   capped at 100. (Tables and code say "bonus"; people read "poin tambahan".)
 * - What the scores are based on: rubric reviews per work, delays caused by
 *   the client, and the person's own assessment (to compare, never counted).
 * - A quarter is 90% the average of its published months and 10% the 360
 *   review; without a 360 result, just the average.
 */

import type { MessageKey } from "@/shared/i18n/messages"

/** A key of the "kpi" namespace; screens translate it at render. */
type KpiKey = MessageKey<"kpi">

export const KPI_ROLES = ["uiux", "brand", "pm", "webflow"] as const
export type KpiRole = (typeof KPI_ROLES)[number]

/** Role names, the same in both languages (like the job titles). */
export const KPI_ROLE_LABELS: Record<KpiRole, string> = {
  uiux: "UI/UX Designer",
  brand: "Brand Designer",
  pm: "Project Manager",
  webflow: "Webflow Developer",
}

const ROLE_BY_JOB_TITLE: Record<string, KpiRole> = {
  Designer: "uiux",
  "Project Manager": "pm",
  "Web Developer": "webflow",
}

export function isKpiRole(value: unknown): value is KpiRole {
  return KPI_ROLES.includes(value as KpiRole)
}

/** The role someone is scored on: their own setting, else their job title's. */
export function kpiRoleOf(person: {
  kpi_role?: string | null
  job_title?: string | null
}): KpiRole | null {
  if (isKpiRole(person.kpi_role)) return person.kpi_role
  return ROLE_BY_JOB_TITLE[person.job_title ?? ""] ?? null
}

// --- KPI list -----------------------------------------------------------------

export const KPI_MODES = ["project", "internal"] as const
export type KpiMode = (typeof KPI_MODES)[number]

export type KpiDefinition = {
  key: string
  weight: number
  label: KpiKey
  target: KpiKey
}

const def = (
  key: string,
  weight: number,
  label: KpiKey,
  target: KpiKey,
): KpiDefinition => ({ key, weight, label, target })

export const KPI_DEFINITIONS: Record<
  KpiRole,
  Record<KpiMode, KpiDefinition[]>
> = {
  uiux: {
    project: [
      def("quality", 35, "kDesignQuality", "tRubric"),
      def("on_time", 25, "kOnTime", "tDeadlines"),
      def("own_revision", 15, "kOwnRevision", "tOwnRevision"),
      def("handoff", 15, "kHandoff", "tHandoff"),
      def("client_satisfaction", 10, "kClientHappy", "tSurvey"),
    ],
    internal: [
      def("output", 40, "kCaseStudies", "tCaseStudiesUiux"),
      def("output_quality", 35, "kCaseStudyQuality", "tRubricPublish"),
      def("schedule", 15, "kSchedule", "tSchedule"),
      def("studio_asset", 10, "kStudioAsset", "tAssetUiux"),
    ],
  },
  brand: {
    project: [
      def("quality", 35, "kConceptQuality", "tRubric"),
      def("on_time", 25, "kOnTime", "tDeadlines"),
      def("final_files", 15, "kFinalFiles", "tFinalFiles"),
      def("own_revision", 15, "kOwnRevision", "tOwnRevision"),
      def("client_satisfaction", 10, "kClientHappy", "tSurvey"),
    ],
    internal: [
      def("output", 40, "kCaseStudies", "tCaseStudiesBrand"),
      def("output_quality", 35, "kWorkQuality", "tRubricPublish"),
      def("schedule", 15, "kSchedule", "tSchedule"),
      def("studio_asset", 10, "kStudioAsset", "tAssetBrand"),
    ],
  },
  pm: {
    project: [
      def("on_time", 25, "kOnTime", "tMilestones"),
      def("hours", 20, "kHours", "tHours"),
      def("brief_quality", 15, "kBriefs", "tBriefs"),
      def("client_comms", 15, "kClientComms", "tClientComms"),
      def("client_satisfaction", 15, "kClientHappy", "tSurvey"),
      def("invoicing", 10, "kInvoicing", "tInvoicing"),
    ],
    internal: [
      def("output", 35, "kSops", "tSops"),
      def("lead_followup", 30, "kLeads", "tLeads"),
      def("retro", 20, "kRetro", "tRetro"),
      def("case_study_support", 15, "kCaseSupport", "tCaseSupport"),
    ],
  },
  webflow: {
    project: [
      def("build_accuracy", 30, "kBuildAccuracy", "tRubric"),
      def("on_time", 25, "kOnTime", "tDeadlines"),
      def("technical", 20, "kTechnical", "tTechnical"),
      def("post_launch_bugs", 15, "kBugs", "tBugs"),
      def("client_handoff", 10, "kClientHandoff", "tClientHandoff"),
    ],
    internal: [
      def("output", 40, "kTemplates", "tTemplates"),
      def("output_quality", 30, "kBuildQuality", "tBuildQuality"),
      def("site_care", 20, "kSiteCare", "tSiteCare"),
      def("exploration", 10, "kExploration", "tExploration"),
    ],
  },
}

/** Do a mode's weights add up to 100? */
export function weightsAreValid(items: { weight: number }[]) {
  return items.reduce((sum, i) => sum + i.weight, 0) === 100
}

// --- scoring --------------------------------------------------------------------

export const MAX_BONUS = 5

/** Whole points from 1, each with a reason, at most MAX_BONUS together. */
export function bonusesAreValid(items: { points: number; reason: string }[]) {
  return (
    items.every(
      (b) =>
        Number.isInteger(b.points) && b.points >= 1 && b.reason.trim() !== "",
    ) && items.reduce((sum, b) => sum + b.points, 0) <= MAX_BONUS
  )
}

/** 1–5, whole numbers only. */
export function isKpiScore(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 5
}

export type ScoredItem = {
  mode: KpiMode
  weight: number
  score: number | null
}

/** A mode's 1–5 score over its scored KPIs; null when none is. */
export function modeScore(items: { weight: number; score: number | null }[]) {
  let weighted = 0
  let weights = 0
  for (const item of items) {
    if (item.score === null) continue
    weighted += item.score * item.weight
    weights += item.weight
  }
  return weights > 0 ? weighted / weights : null
}

/** What still keeps a month from having a final score. */
export type MonthGap = "days" | KpiMode | "attitude"

export type MonthResult = {
  /** 1–5 per mode; null when it has no score or no days. */
  project: number | null
  internal: number | null
  /** Share of the month spent on projects, 0–1; null without days. */
  projectShare: number | null
  /** 1–5. */
  work: number | null
  /** 0–100, unrounded. */
  final: number | null
  gaps: MonthGap[]
}

export function monthResult({
  projectDays,
  internalDays,
  items,
  attitude,
  bonus = 0,
}: {
  projectDays: number
  internalDays: number
  items: ScoredItem[]
  attitude: number | null
  bonus?: number
}): MonthResult {
  const days = { project: projectDays, internal: internalDays }
  const total = projectDays + internalDays
  const scores = {
    project:
      projectDays > 0
        ? modeScore(items.filter((i) => i.mode === "project"))
        : null,
    internal:
      internalDays > 0
        ? modeScore(items.filter((i) => i.mode === "internal"))
        : null,
  }

  const gaps: MonthGap[] = []
  if (total <= 0) gaps.push("days")
  for (const mode of KPI_MODES)
    if (days[mode] > 0 && scores[mode] === null) gaps.push(mode)
  if (attitude === null) gaps.push("attitude")

  const workKnown =
    total > 0 && KPI_MODES.every((m) => days[m] <= 0 || scores[m] !== null)
  const work = workKnown
    ? KPI_MODES.reduce(
        (sum, m) => sum + (days[m] / total) * (scores[m] ?? 0),
        0,
      )
    : null
  const extra = Math.min(MAX_BONUS, Math.max(0, bonus))
  return {
    ...scores,
    projectShare: total > 0 ? projectDays / total : null,
    work,
    final:
      work === null || attitude === null
        ? null
        : Math.min(100, 20 * (0.8 * work + 0.2 * attitude) + extra),
    gaps,
  }
}

/** The average of the months that have a score; null when none has. */
export function averageScore(finals: (number | null)[]) {
  const known = finals.filter((f): f is number => f !== null)
  return known.length
    ? known.reduce((sum, f) => sum + f, 0) / known.length
    : null
}

const REVIEW_SHARE = 0.1

/** A quarter's score from its months and the 360 average (1–5, or null). */
export function quarterScore(
  finals: (number | null)[],
  review360: number | null,
) {
  const months = averageScore(finals)
  if (months === null || review360 === null) return months
  return (1 - REVIEW_SHARE) * months + REVIEW_SHARE * 20 * review360
}

export type CategoryTone = "success" | "info" | "warning" | "destructive"

/**
 * Best first: 85 / 70 / 55 (Kretya's decision, 24 Dec 2026). On the 1–5
 * scale all 3s make 60 and all 4s 80, so "on target" takes mostly 4s.
 */
export const KPI_CATEGORIES: {
  min: number
  label: KpiKey
  tone: CategoryTone
}[] = [
  { min: 85, label: "catAbove", tone: "success" },
  { min: 70, label: "catOnTarget", tone: "info" },
  { min: 55, label: "catBelow", tone: "warning" },
  { min: -Infinity, label: "catPlan", tone: "destructive" },
]

/** One decimal, as shown. */
export function roundScore(score: number) {
  return Math.round((score + Number.EPSILON) * 10) / 10
}

/** By the score as shown, so 79.96 (shown as 80.0) reads as 80. */
export function categoryFor(score: number | null) {
  if (score === null) return null
  const shown = roundScore(score)
  return (
    KPI_CATEGORIES.find((c) => shown >= c.min) ??
    KPI_CATEGORIES[KPI_CATEGORIES.length - 1]
  )
}

// --- rubric -----------------------------------------------------------------------

/** What a work is judged on. Column names of kpi_rubric_reviews; the weights
 *  are also in its `average` (migrations/kpi_monthly_inputs.sql). */
export const RUBRIC_CRITERIA = [
  { key: "c_brief", weight: 25, label: "rBrief", hint: "rBriefHint" },
  { key: "c_visual", weight: 25, label: "rVisual", hint: "rVisualHint" },
  {
    key: "c_consistent",
    weight: 20,
    label: "rConsistent",
    hint: "rConsistentHint",
  },
  { key: "c_ready", weight: 15, label: "rReady", hint: "rReadyHint" },
  { key: "c_explain", weight: 15, label: "rExplain", hint: "rExplainHint" },
] as const satisfies {
  key: string
  weight: number
  label: KpiKey
  hint: KpiKey
}[]
export type RubricCriterion = (typeof RUBRIC_CRITERIA)[number]["key"]
export type RubricScores = Record<RubricCriterion, number | null>

/** The criterion a project manager scores; stakeholders score all five. */
export const PM_CRITERION: RubricCriterion = "c_ready"

/** From here a work may go to the client or be published. */
export const RUBRIC_PASS = 4

/** Roles whose work is judged with the rubric. */
export const hasRubric = (role: KpiRole | null) =>
  role !== null && role !== "pm"

/** Weighted 1–5; null until all five are scored. */
export function rubricAverage(scores: RubricScores) {
  let sum = 0
  for (const c of RUBRIC_CRITERIA) {
    const score = scores[c.key]
    if (score === null) return null
    sum += score * c.weight
  }
  return sum / 100
}

/** The rubric's KPI in each mode, where the role has one. */
export function isRubricKpi(item: { mode: KpiMode; key: string }) {
  return item.mode === "project"
    ? item.key === "quality" || item.key === "build_accuracy"
    : item.key === "output_quality"
}

// --- contesting a score -------------------------------------------------------------

/** Working days after publishing in which a score can be contested. */
export const DISPUTE_DAYS = 5

/** "2027-02-28", 1 → "2027-03-01" */
export function shiftDay(day: string, by: number) {
  return new Date(Date.parse(day) + by * 86_400_000).toISOString().slice(0, 10)
}

/** The date `count` working days after `from` (which doesn't count). */
export function addWorkingDays(
  from: string,
  count: number,
  holidays: ReadonlySet<string>,
) {
  let day = from
  for (let left = count; left > 0; ) {
    day = shiftDay(day, 1)
    const weekday = new Date(day).getUTCDay()
    if (weekday !== 0 && weekday !== 6 && !holidays.has(day)) left -= 1
  }
  return day
}

// --- periods ----------------------------------------------------------------------

/** First month scored this way; the quarters before keep the old score. */
export const MONTHLY_KPI_START = "2027-01"
/** The last quarter on the old score. */
export const LAST_OLD_KPI_QUARTER = "2026-Q4"
/** Trial months: marked as such, and still counted in the year score
 *  (Kretya's decision, 24 Dec 2026). */
const TRIAL_MONTHS = ["2027-01", "2027-02", "2027-03"]

export const isTrialMonth = (month: string) => TRIAL_MONTHS.includes(month)

/** Is this period ("2027-Q1", "2027-All") scored monthly? */
export function usesMonthlyKpi(scope: string) {
  return (
    /^\d{4}-(Q[1-4]|All)$/.test(scope) &&
    scope.slice(0, 4) >= MONTHLY_KPI_START.slice(0, 4)
  )
}

export const isMonth = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)

/** "2027-02" → "2027-Q1". */
export function quarterOfMonth(month: string) {
  return `${month.slice(0, 4)}-Q${Math.ceil(Number(month.slice(5)) / 3)}`
}

/** The months of "2027-Q1" (three) or "2027-All" (twelve). */
export function monthsOf(scope: string) {
  const [year, part] = scope.split("-")
  const first = part === "All" ? 1 : (Number(part.slice(1)) - 1) * 3 + 1
  return Array.from(
    { length: part === "All" ? 12 : 3 },
    (_, i) => `${year}-${String(first + i).padStart(2, "0")}`,
  )
}

// --- working days --------------------------------------------------------------------

export type MonthWeek = {
  /** First day of the week inside the month (yyyy-mm-dd): the row's key. */
  start: string
  end: string
  /** Its Mondays to Fridays inside the month. */
  weekdays: string[]
}

/** A month's weeks (Monday first), cut at the month's edges; a cut-off with
 *  only a weekend is left out. */
export function weeksOf(month: string): MonthWeek[] {
  const [year, m] = month.split("-").map(Number)
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate()
  const weeks: MonthWeek[] = []
  let current: MonthWeek | null = null
  for (let day = 1; day <= last; day++) {
    const weekday = new Date(Date.UTC(year, m - 1, day)).getUTCDay()
    const date = `${month}-${String(day).padStart(2, "0")}`
    if (!current || weekday === 1) {
      current = { start: date, end: date, weekdays: [] }
      weeks.push(current)
    }
    current.end = date
    if (weekday !== 0 && weekday !== 6) current.weekdays.push(date)
  }
  return weeks.filter((w) => w.weekdays.length > 0)
}

/** Working days someone has in a week: no holidays, no leave, and not before
 *  they joined. */
export function availableDays(
  week: MonthWeek,
  {
    holidays,
    leave,
    joinDate,
  }: {
    holidays: ReadonlySet<string>
    /** Approved leave, inclusive (yyyy-mm-dd). */
    leave: { start: string; end: string }[]
    joinDate: string | null
  },
) {
  return week.weekdays.filter(
    (day) =>
      !holidays.has(day) &&
      !(joinDate && day < joinDate) &&
      !leave.some((l) => day >= l.start && day <= l.end),
  ).length
}

/** 0, 0.5, 1, … */
export const isHalfDays = (n: number) => n >= 0 && Number.isInteger(n * 2)

/** What a working day goes to. Brief and other are both internal. */
export const DAY_KINDS = ["project", "brief", "other"] as const
export type DayKind = (typeof DAY_KINDS)[number]
export type DaySplit = Record<DayKind, number>

/** How far a week's working days are divided over the kinds of work. */
export function dayFill(split: DaySplit, available: number) {
  const total = DAY_KINDS.reduce((sum, kind) => sum + split[kind], 0)
  const rest = available - total
  const state =
    total === 0 ? "empty" : rest > 0 ? "short" : rest < 0 ? "over" : "full"
  return { total, rest, state } as const
}

/** Days on other internal tasks are part of the internal days. */
export const otherIsValid = (otherDays: number, internalDays: number) =>
  isHalfDays(otherDays) && otherDays <= internalDays

/** Half days are allowed; project + internal must fill the week. */
export function splitIsValid(
  projectDays: number,
  internalDays: number,
  available: number,
) {
  return (
    available > 0 &&
    isHalfDays(projectDays) &&
    isHalfDays(internalDays) &&
    projectDays + internalDays === available
  )
}
