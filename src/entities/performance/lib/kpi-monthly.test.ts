import { describe, expect, it } from "vitest"
import {
  addWorkingDays,
  availableDays,
  averageScore,
  bonusesAreValid,
  categoryFor,
  hasRubric,
  isKpiScore,
  isRubricKpi,
  KPI_DEFINITIONS,
  KPI_MODES,
  KPI_ROLES,
  kpiRoleOf,
  monthResult,
  monthsOf,
  quarterOfMonth,
  quarterScore,
  roundScore,
  RUBRIC_CRITERIA,
  rubricAverage,
  dayFill,
  otherIsValid,
  splitIsValid,
  usesMonthlyKpi,
  weeksOf,
  weightsAreValid,
  type KpiMode,
  type KpiRole,
} from "./kpi-monthly"

/** Items of a role with these scores, by KPI key ("project.quality"). */
const items = (role: KpiRole, scores: Record<string, number | null>) =>
  KPI_MODES.flatMap((mode: KpiMode) =>
    KPI_DEFINITIONS[role][mode].map((d) => ({
      mode,
      weight: d.weight,
      score: scores[`${mode}.${d.key}`] ?? null,
    })),
  )

const project = {
  "project.quality": 4,
  "project.on_time": 3,
  "project.own_revision": 4,
  "project.handoff": 5,
  "project.client_satisfaction": 4,
}
const internal = {
  "internal.output": 4,
  "internal.output_quality": 4,
  "internal.schedule": 5,
  "internal.studio_asset": 2,
}

describe("KPI definitions", () => {
  it("add up to 100 for every role and mode, with unique keys", () => {
    for (const role of KPI_ROLES)
      for (const mode of KPI_MODES) {
        const defs = KPI_DEFINITIONS[role][mode]
        expect(weightsAreValid(defs), `${role} ${mode}`).toBe(true)
        expect(new Set(defs.map((d) => d.key)).size).toBe(defs.length)
      }
  })

  it("rejects weights that don't", () => {
    expect(weightsAreValid([{ weight: 60 }, { weight: 30 }])).toBe(false)
  })
})

describe("kpiRoleOf", () => {
  it("follows the job title unless a role is set", () => {
    expect(kpiRoleOf({ job_title: "Designer" })).toBe("uiux")
    expect(kpiRoleOf({ job_title: "Designer", kpi_role: "brand" })).toBe(
      "brand",
    )
    expect(kpiRoleOf({ job_title: "Web Developer" })).toBe("webflow")
    expect(kpiRoleOf({ job_title: "Admin" })).toBeNull()
  })
})

describe("monthResult", () => {
  it("scores a mixed month (spec test 1)", () => {
    const r = monthResult({
      projectDays: 12,
      internalDays: 8,
      items: items("uiux", { ...project, ...internal }),
      attitude: 4,
    })
    expect(r.project).toBeCloseTo(3.9)
    expect(r.internal).toBeCloseTo(3.95)
    expect(r.work).toBeCloseTo(3.92)
    expect(r.final).toBeCloseTo(78.72)
    expect(roundScore(r.final!)).toBe(78.7)
    expect(categoryFor(r.final)?.label).toBe("catOnTarget")
    expect(r.gaps).toEqual([])
  })

  it("uses only the project score in a full project month (spec test 3)", () => {
    const r = monthResult({
      projectDays: 20,
      internalDays: 0,
      items: items("uiux", { ...project, ...internal }),
      attitude: 4,
    })
    expect(r.internal).toBeNull()
    expect(r.work).toBeCloseTo(3.9)
    expect(r.gaps).toEqual([])
  })

  it("gives an unscored KPI's weight to the others", () => {
    const r = monthResult({
      projectDays: 20,
      internalDays: 0,
      // 4x35 + 3x25 + 4x15 + 5x15 = 350 over the 90 that was scored.
      items: items("uiux", { ...project, "project.client_satisfaction": null }),
      attitude: 4,
    })
    expect(r.project).toBeCloseTo(350 / 90)
  })

  it("has no final score while something is missing, and says what", () => {
    expect(
      monthResult({
        projectDays: 12,
        internalDays: 8,
        items: items("uiux", project),
        attitude: null,
      }),
    ).toMatchObject({
      work: null,
      final: null,
      gaps: ["internal", "attitude"],
    })
    expect(
      monthResult({
        projectDays: 0,
        internalDays: 0,
        items: items("uiux", project),
        attitude: 3,
      }),
    ).toMatchObject({ final: null, gaps: ["days"] })
  })

  it("puts all 3s at 60 and all 4s at 80", () => {
    const all = (score: number) =>
      monthResult({
        projectDays: 10,
        internalDays: 10,
        items: items("pm", {}).map((i) => ({ ...i, score })),
        attitude: score,
      }).final
    expect(all(3)).toBeCloseTo(60)
    // 85 / 70 / 55: all 3s need improvement, all 4s are on target.
    expect(categoryFor(all(3))?.label).toBe("catBelow")
    expect(all(4)).toBeCloseTo(80)
    expect(categoryFor(all(4))?.label).toBe("catOnTarget")
  })

  it("caps the bonus at 5 and the final score at 100", () => {
    const month = (score: number, bonus: number) =>
      monthResult({
        projectDays: 20,
        internalDays: 0,
        items: items("webflow", {}).map((i) => ({ ...i, score })),
        attitude: score,
        bonus,
      }).final
    expect(month(3, 9)).toBeCloseTo(65)
    expect(month(5, 5)).toBe(100)
  })
})

describe("quarterScore", () => {
  it("is 90% the months and 10% the 360 (spec test 2)", () => {
    expect(roundScore(quarterScore([82, 78.7, 80], 4)!)).toBe(80.2)
    expect(quarterScore([80, 80, 80], 5)).toBeCloseTo(82)
  })
  it("is the months alone without a 360 result", () => {
    expect(quarterScore([80, null, 70], null)).toBe(75)
  })
  it("needs a published month", () => {
    expect(quarterScore([null, null, null], 5)).toBeNull()
  })
})

describe("averageScore", () => {
  it("averages the months of a quarter", () => {
    expect(roundScore(averageScore([82, 78.7, 80])!)).toBe(80.2)
  })

  it("makes the year score from Q1 to Q4, the trial quarter included", () => {
    const quarters = [quarterScore([70, 72, 74], null), 80, 84, 90]
    expect(averageScore(quarters)).toBeCloseTo((72 + 80 + 84 + 90) / 4)
    expect(averageScore([78, null, null, null])).toBe(78)
  })

  it("skips months without a score", () => {
    expect(averageScore([80, null, 70])).toBe(75)
    expect(averageScore([null, null, null])).toBeNull()
  })
})

describe("categoryFor", () => {
  it("goes by the score as shown", () => {
    expect(categoryFor(84.96)?.label).toBe("catAbove")
    expect(categoryFor(84.94)?.label).toBe("catOnTarget")
    expect(categoryFor(70)?.label).toBe("catOnTarget")
    expect(categoryFor(69.9)?.label).toBe("catBelow")
    expect(categoryFor(55)?.label).toBe("catBelow")
    expect(categoryFor(54.9)?.label).toBe("catPlan")
    expect(categoryFor(null)).toBeNull()
  })

  it("keeps spec test 1 on target, and puts all 3s below it", () => {
    expect(categoryFor(78.72)?.label).toBe("catOnTarget")
    expect(categoryFor(60)?.label).toBe("catBelow")
    expect(categoryFor(80)?.label).toBe("catOnTarget")
    expect(categoryFor(85)?.label).toBe("catAbove")
    expect(categoryFor(null)).toBeNull()
  })
})

describe("isKpiScore", () => {
  it("takes whole numbers from 1 to 5", () => {
    expect([1, 3, 5].every(isKpiScore)).toBe(true)
    expect([0, 6, 3.5, null, "3"].some(isKpiScore)).toBe(false)
  })
})

describe("periods", () => {
  it("switches at 2027", () => {
    expect(usesMonthlyKpi("2026-Q4")).toBe(false)
    expect(usesMonthlyKpi("2026-All")).toBe(false)
    expect(usesMonthlyKpi("2027-Q1")).toBe(true)
    expect(usesMonthlyKpi("2027-All")).toBe(true)
  })

  it("lists a period's months", () => {
    expect(monthsOf("2027-Q4")).toEqual(["2027-10", "2027-11", "2027-12"])
    expect(monthsOf("2027-All")).toHaveLength(12)
    expect(quarterOfMonth("2027-03")).toBe("2027-Q1")
    expect(quarterOfMonth("2027-04")).toBe("2027-Q2")
  })
})

describe("weeksOf", () => {
  it("cuts weeks at the month's edges", () => {
    // 1 January 2027 is a Friday, 31 January a Sunday.
    expect(weeksOf("2027-01").map((w) => [w.start, w.weekdays.length])).toEqual(
      [
        ["2027-01-01", 1],
        ["2027-01-04", 5],
        ["2027-01-11", 5],
        ["2027-01-18", 5],
        ["2027-01-25", 5],
      ],
    )
  })

  it("leaves out a cut-off that is only a weekend", () => {
    // 1 May 2027 is a Saturday.
    expect(weeksOf("2027-05")[0].start).toBe("2027-05-03")
  })
})

describe("availableDays", () => {
  const week = weeksOf("2027-02")[0] // Mon 1 – Sun 7 February

  it("takes off holidays, leave and days before joining", () => {
    const none = { holidays: new Set<string>(), leave: [], joinDate: null }
    expect(availableDays(week, none)).toBe(5)
    expect(
      availableDays(week, {
        holidays: new Set(["2027-02-02"]),
        leave: [{ start: "2027-02-04", end: "2027-02-08" }],
        joinDate: null,
      }),
    ).toBe(2)
    expect(availableDays(week, { ...none, joinDate: "2027-02-03" })).toBe(3)
  })

  it("keeps the days on other tasks inside the internal days", () => {
    expect(otherIsValid(1.5, 2)).toBe(true)
    expect(otherIsValid(0, 0)).toBe(true)
    expect(otherIsValid(2.5, 2)).toBe(false)
    expect(otherIsValid(0.3, 2)).toBe(false)
    expect(otherIsValid(-1, 2)).toBe(false)
  })
  it("wants project and internal days to fill the week", () => {
    expect(splitIsValid(3, 2, 5)).toBe(true)
    expect(splitIsValid(2.5, 2.5, 5)).toBe(true)
    expect(splitIsValid(3, 3, 5)).toBe(false)
    expect(splitIsValid(2.3, 2.7, 5)).toBe(false)
    expect(splitIsValid(-1, 6, 5)).toBe(false)
    expect(splitIsValid(0, 0, 0)).toBe(false)
  })
})

describe("bonus", () => {
  it("adds up to five points, each with a reason", () => {
    expect(bonusesAreValid([])).toBe(true)
    expect(
      bonusesAreValid([
        { points: 3, reason: "Featured di Behance" },
        { points: 2, reason: "Dribbble Popular" },
      ]),
    ).toBe(true)
    expect(bonusesAreValid([{ points: 6, reason: "x" }])).toBe(false)
    expect(
      bonusesAreValid([
        { points: 3, reason: "x" },
        { points: 3, reason: "y" },
      ]),
    ).toBe(false)
    expect(bonusesAreValid([{ points: -1, reason: "x" }])).toBe(false)
    expect(bonusesAreValid([{ points: 1.5, reason: "x" }])).toBe(false)
    expect(bonusesAreValid([{ points: 1, reason: " " }])).toBe(false)
  })
})

describe("rubric", () => {
  const scores = {
    c_brief: 4,
    c_visual: 4,
    c_consistent: 3,
    c_ready: 5,
    c_explain: 3,
  }

  it("weights the criteria, 100 in total", () => {
    expect(weightsAreValid([...RUBRIC_CRITERIA])).toBe(true)
    expect(rubricAverage(scores)).toBeCloseTo(3.8)
  })

  it("waits for all five", () => {
    expect(rubricAverage({ ...scores, c_ready: null })).toBeNull()
  })

  it("belongs to one KPI per mode for everyone but PMs", () => {
    for (const role of KPI_ROLES)
      for (const mode of KPI_MODES)
        expect(
          KPI_DEFINITIONS[role][mode].filter((d) =>
            isRubricKpi({ mode, key: d.key }),
          ),
        ).toHaveLength(hasRubric(role) ? 1 : 0)
  })
})

describe("addWorkingDays", () => {
  it("skips weekends and holidays", () => {
    // Wednesday 3 February 2027 → Wednesday 10 February.
    expect(addWorkingDays("2027-02-03", 5, new Set())).toBe("2027-02-10")
    expect(addWorkingDays("2027-02-03", 5, new Set(["2027-02-08"]))).toBe(
      "2027-02-11",
    )
    // Published on a Saturday: Monday is the first day.
    expect(addWorkingDays("2027-02-06", 5, new Set())).toBe("2027-02-12")
  })
})

describe("dayFill", () => {
  const fill = (project: number, brief: number, other: number, days = 5) =>
    dayFill({ project, brief, other }, days)
  it("says how many days still need a place", () => {
    expect(fill(0, 0, 0)).toEqual({ total: 0, rest: 5, state: "empty" })
    expect(fill(3, 0, 0)).toEqual({ total: 3, rest: 2, state: "short" })
    expect(fill(3, 0.5, 1.5)).toEqual({ total: 5, rest: 0, state: "full" })
    expect(fill(3, 0, 0, 2)).toEqual({ total: 3, rest: -1, state: "over" })
  })
})
