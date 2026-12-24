import {
  daysOff,
  employees,
  type Supabase,
} from "@/app/(main)/performance/actions/kpi-server"
import {
  availableDays,
  kpiRoleOf,
  MONTHLY_KPI_START,
  quarterOfMonth,
  shiftDay,
  weeksOf,
} from "@/entities/performance/lib/kpi-monthly"
import {
  daysReminderDue,
  mondayOf,
  scoresReminderDue,
  shortNames,
  whoFillsDays,
} from "@/entities/performance/lib/kpi-reminders"
import { createAdminClient } from "@/shared/api/supabase/admin"
import { accessLevel } from "@/shared/config/access"
import { todayIn } from "@/shared/lib/santuy"
import { createHash } from "crypto"
import { format } from "date-fns"
import { id as idLocale } from "date-fns/locale"

const TYPE = "kpi_reminder"
type Notice = { to: string; title: string; message: string; link: string }

/** The day it last ran to the end: once a day is enough. */
let ranOn = ""

/** The same id for the same notice, so sending it again changes nothing. */
function noticeId(kind: string, to: string, day: string) {
  const h = createHash("sha256").update(`${TYPE}:${kind}:${to}:${day}`)
  const hex = h.digest("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

const label = (day: string, pattern: string) =>
  format(new Date(`${day}T12:00:00Z`), pattern, { locale: idLocale })

/**
 * The monthly KPI's reminders, from 08:00 WIB (lib/jobs/runner.ts):
 * - The week's first working day: PMs hear whose days in past weeks still
 *   have to be divided.
 * - The 3rd and the 7th (or the next working day): stakeholders hear whose
 *   score of last month isn't published.
 * Nothing goes out when everything is filled in.
 */
export async function runKpiReminders(now = new Date()) {
  const today = todayIn("Asia/Jakarta", now)
  if (today === ranOn) return { sent: 0 }
  const month = today.slice(0, 7)
  const lastMonth = shiftDay(`${month}-01`, -1).slice(0, 7)
  const months = [lastMonth, month].filter((m) => m >= MONTHLY_KPI_START)
  if (months.length === 0) return { sent: 0 }

  const db = createAdminClient()
  const reader = db as unknown as Supabase
  const people = (await employees(reader)).filter((p) => kpiRoleOf(p))
  const ids = people.map((p) => p.id)
  const { holidays, leaveOf } = await daysOff(
    reader,
    ids,
    `${lastMonth}-01`,
    today,
  )
  const askDays = daysReminderDue(today, holidays)
  const askScores = scoresReminderDue(today, holidays) && months.length === 2
  if (ids.length === 0 || (!askDays && !askScores)) {
    ranOn = today
    return { sent: 0 }
  }

  const [allocations, reviews, team] = await Promise.all([
    db
      .from("kpi_day_allocations")
      .select("user_id, week_start, project_days, internal_days")
      .in("month", months)
      .in("user_id", ids),
    db
      .from("kpi_month_reviews")
      .select("user_id, month")
      .in("month", months)
      .in("user_id", ids)
      .not("published_at", "is", null),
    db
      .from("profiles")
      .select("id, role, job_title")
      .or('role.eq.stakeholder,job_title.eq."Project Manager"'),
  ])
  const error = allocations.error ?? reviews.error ?? team.error
  if (error) throw new Error(error.message)
  const published = new Set(
    (reviews.data ?? []).map((r) => `${r.user_id}:${r.month}`),
  )
  const filled = new Map(
    (allocations.data ?? []).map((a) => [
      `${a.user_id}:${a.week_start}`,
      Number(a.project_days) + Number(a.internal_days),
    ]),
  )
  const having = (level: string) =>
    (team.data ?? []).filter((p) => accessLevel(p) === level).map((p) => p.id)
  const stakeholders = having("stakeholder")
  const nameOf = new Map(people.map((p) => [p.id, p.full_name ?? ""]))
  const names = (list: string[]) =>
    shortNames(list.map((id) => nameOf.get(id) ?? ""))

  /** The weeks of a month this person worked in, and how many days. */
  const workedWeeks = (person: (typeof people)[number], m: string) =>
    weeksOf(m)
      .map((week) => ({
        ...week,
        days: availableDays(week, {
          holidays,
          leave: leaveOf(person.id),
          joinDate: person.join_date,
        }),
      }))
      .filter((week) => week.days > 0)

  const notices: (Notice & { kind: string })[] = []
  if (askDays) {
    const monday = mondayOf(today)
    const open = new Map(
      people.map((person) => [
        person.id,
        months
          .filter((m) => !published.has(`${person.id}:${m}`))
          .flatMap((m) => workedWeeks(person, m))
          .filter(
            (week) =>
              week.end < monday &&
              (filled.get(`${person.id}:${week.start}`) ?? 0) !== week.days,
          ),
      ]),
    )
    const missing = ids.filter((id) => open.get(id)?.length)
    for (const { to, people: list } of whoFillsDays(
      missing,
      having("pm"),
      stakeholders,
    )) {
      const weeks = [
        ...new Map(
          list.flatMap((id) => open.get(id) ?? []).map((w) => [w.start, w]),
        ).values(),
      ].sort((a, b) => a.start.localeCompare(b.start))
      const [first] = weeks
      const m = first.start.slice(0, 7)
      notices.push({
        kind: "days",
        to,
        title: "Hari belum dibagi",
        message: `${names(list)} · ${
          weeks.length === 1
            ? `minggu ${label(first.start, "d")}–${label(first.end, "d MMM")}`
            : `${weeks.length} minggu, mulai ${label(first.start, "d MMM")}`
        }`,
        link: `/performance/days?period=${quarterOfMonth(m)}&month=${m}`,
      })
    }
  }
  if (askScores) {
    const waiting = people
      .filter(
        (person) =>
          !published.has(`${person.id}:${lastMonth}`) &&
          workedWeeks(person, lastMonth).length > 0,
      )
      .map((person) => person.id)
    if (waiting.length > 0)
      for (const to of stakeholders)
        notices.push({
          kind: "scores",
          to,
          title: `Nilai ${label(`${lastMonth}-01`, "MMM")} belum terbit`,
          message: `${names(waiting)} · ${waiting.length} orang belum dinilai`,
          link: `/performance?period=${quarterOfMonth(lastMonth)}`,
        })
  }

  if (notices.length > 0) {
    const { error: failed } = await db.from("notifications").upsert(
      notices.map(({ kind, to, ...notice }) => ({
        id: noticeId(kind, to, today),
        user_id: to,
        type: TYPE,
        ...notice,
      })),
      { onConflict: "id", ignoreDuplicates: true },
    )
    if (failed) throw new Error(failed.message)
  }
  ranOn = today
  return { sent: notices.length }
}
