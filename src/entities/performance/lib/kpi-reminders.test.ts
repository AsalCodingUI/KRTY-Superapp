import { describe, expect, it } from "vitest"
import {
  daysReminderDue,
  scoresReminderDue,
  shortNames,
  whoFillsDays,
} from "./kpi-reminders"

const none = new Set<string>()
const dueDays = (
  month: string,
  due: (day: string, holidays: ReadonlySet<string>) => boolean,
  holidays: ReadonlySet<string> = none,
) =>
  Array.from({ length: 28 }, (_, i) => String(i + 1).padStart(2, "0")).filter(
    (d) => due(`${month}-${d}`, holidays),
  )

describe("daysReminderDue", () => {
  it("is every Monday", () => {
    expect(dueDays("2027-02", daysReminderDue)).toEqual([
      "01",
      "08",
      "15",
      "22",
    ])
  })
  it("waits for the first working day after a holiday", () => {
    expect(
      dueDays("2027-02", daysReminderDue, new Set(["2027-02-08"])),
    ).toEqual(["01", "09", "15", "22"])
  })
  it("skips a week that's off altogether", () => {
    const week = new Set(
      ["08", "09", "10", "11", "12"].map((d) => `2027-02-${d}`),
    )
    expect(dueDays("2027-02", daysReminderDue, week)).toEqual([
      "01",
      "15",
      "22",
    ])
  })
})

describe("scoresReminderDue", () => {
  it("is the 3rd and the 7th", () => {
    expect(dueDays("2027-09", scoresReminderDue)).toEqual(["03", "07"])
  })
  it("moves off weekends", () => {
    // 3 January 2027 is a Sunday; 7 February too.
    expect(dueDays("2027-01", scoresReminderDue)).toEqual(["04", "07"])
    expect(dueDays("2027-02", scoresReminderDue)).toEqual(["03", "08"])
  })
})

describe("whoFillsDays", () => {
  it("asks each PM about the others", () => {
    expect(whoFillsDays(["a", "p1"], ["p1", "p2"], ["s"])).toEqual([
      { to: "p1", people: ["a"] },
      { to: "p2", people: ["a", "p1"] },
    ])
  })
  it("asks stakeholders about the only PM", () => {
    expect(whoFillsDays(["a", "p1"], ["p1"], ["s"])).toEqual([
      { to: "p1", people: ["a"] },
      { to: "s", people: ["p1"] },
    ])
  })
  it("asks stakeholders about everyone without a PM", () => {
    expect(whoFillsDays(["a"], [], ["s"])).toEqual([{ to: "s", people: ["a"] }])
    expect(whoFillsDays([], ["p1"], ["s"])).toEqual([])
  })
})

it("shortNames keeps the message short", () => {
  expect(shortNames(["Bayu Santoso", "Nadia"])).toBe("Bayu, Nadia")
  expect(shortNames(["A", "B", "C", "D", "E"])).toBe("A, B, C +2 lagi")
})
