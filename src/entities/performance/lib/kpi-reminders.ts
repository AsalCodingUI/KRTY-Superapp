/** When the monthly KPI's reminders go out, and to whom. The server's job
 *  (shared/lib/jobs/kpi-reminders.ts) reads the data and sends them. */
import { shiftDay } from "./kpi-monthly"

const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

/** The Monday of a day's week. */
export const mondayOf = (day: string) =>
  shiftDay(day, -((weekdayOf(day) + 6) % 7))

/** Whether `today` is the first working day on or after `from`. */
export function isFirstWorkday(
  today: string,
  from: string,
  holidays: ReadonlySet<string>,
) {
  const works = (day: string) =>
    ![0, 6].includes(weekdayOf(day)) && !holidays.has(day)
  if (today < from || !works(today)) return false
  for (let day = from; day < today; day = shiftDay(day, 1))
    if (works(day)) return false
  return true
}

/** The week starts today: ask for the weeks before it. */
export const daysReminderDue = (today: string, holidays: ReadonlySet<string>) =>
  isFirstWorkday(today, mondayOf(today), holidays)

/** The 3rd and the 7th (or the next working day): ask for last month's
 *  scores. */
export const scoresReminderDue = (
  today: string,
  holidays: ReadonlySet<string>,
) =>
  [3, 7].some((day) =>
    isFirstWorkday(today, `${today.slice(0, 7)}-0${day}`, holidays),
  )

/**
 * Who hears about whose days: PMs about everyone but themselves, and
 * stakeholders about the people no PM can fill in (the only PM).
 */
export function whoFillsDays(
  missing: string[],
  pms: string[],
  stakeholders: string[],
) {
  const lists = pms.map((id) => ({
    to: id,
    people: missing.filter((person) => person !== id),
  }))
  const left = missing.filter((person) => !pms.some((pm) => pm !== person))
  return [
    ...lists,
    ...stakeholders.map((id) => ({ to: id, people: left })),
  ].filter((list) => list.people.length > 0)
}

/** "Bayu, Nadia, Sari +2 lagi" */
export function shortNames(names: string[], max = 3) {
  const first = names.map((n) => n.trim().split(/\s+/)[0] || "Seseorang")
  const more = first.length - max
  return `${first.slice(0, max).join(", ")}${more > 0 ? ` +${more} lagi` : ""}`
}
