import type { MonthlyPerson } from "@/app/(main)/performance/actions/kpi-monthly-actions"
import { jakartaDay } from "@/entities/performance/lib/kpi-phases"
import { createClient } from "@/shared/api/supabase/server"
import { accessLevel, type AccessLevel } from "@/shared/config/access"
import { idHolidaysBetween } from "@/shared/lib/id-holidays"
import { resolveEffectiveUserId } from "@/shared/lib/impersonation-server"

/** What the monthly KPI's server actions share (kpi-monthly-actions.ts,
 *  kpi-inputs-actions.ts): who is asking, the team, and days off. */

export type Supabase = Awaited<ReturnType<typeof createClient>>
export type ProfileRow = MonthlyPerson & {
  kpi_role: string | null
  join_date: string | null
}

export const PROFILE_SELECT =
  "id, full_name, avatar_url, job_title, kpi_role, join_date"

/** Who is asking: the effective (impersonated) user and their level.
 *  `acting` is someone viewing as another person: they can look, but what
 *  only the person themselves may write is refused. */
export async function viewer() {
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
  return {
    supabase,
    id: profile.id,
    level,
    staff: level === "stakeholder",
    acting: profile.id !== user.id,
  }
}

// --- loading --------------------------------------------------------------------

const PAGE = 1000

/** Every row of a query: PostgREST stops at 1000 (a year of team scores). */
export async function allRows<T>(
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

export function groupBy<T>(rows: T[], key: (row: T) => string) {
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
export async function daysOff(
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

/** The last day of a month (yyyy-mm-dd). */
export const monthEnd = (month: string) =>
  jakartaDay(
    new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)),
  )

/** Everyone who gets a monthly score. */
export async function employees(supabase: Supabase) {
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

export const personOf = (p: ProfileRow): MonthlyPerson => ({
  id: p.id,
  full_name: p.full_name,
  avatar_url: p.avatar_url,
  job_title: p.job_title,
})
