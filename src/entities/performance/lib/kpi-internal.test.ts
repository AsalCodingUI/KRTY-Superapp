import { describe, expect, it } from "vitest"
import {
  briefDays,
  briefNeeds,
  countsIn,
  scheduleCount,
  scheduleOf,
  targetProgress,
  type InternalBrief,
} from "./kpi-internal"

const brief = (patch: Partial<InternalBrief> = {}): InternalBrief => ({
  task_id: "t",
  project_id: "p",
  title: "Case study",
  status: "in_progress",
  people: ["u"],
  output_type: "case_study",
  from_client: false,
  client_permission: false,
  swapped: false,
  due_on: null,
  paused_days: 0,
  paused_on: null,
  started_on: "2027-01-05",
  submitted_on: null,
  stages: 3,
  stages_done: 0,
  draft_ready: false,
  c_brief: null,
  c_visual: null,
  c_consistent: null,
  c_ready: null,
  c_explain: null,
  average: null,
  note: null,
  reviewed_on: null,
  ...patch,
})
const passed = (patch: Partial<InternalBrief> = {}) =>
  brief({ status: "done", average: 4, reviewed_on: "2027-02-10", ...patch })

const Q = "2027-Q1"

describe("targetProgress", () => {
  it("adds up scattered free days (spec test 4)", () => {
    const [t] = targetProgress("uiux", 5 + 5 + 5, [], Q)
    expect(t).toMatchObject({ target: 1.5, finished: 1, draft: true })
  })
  it("matches a quarter without projects (spec section 7)", () => {
    const of = (role: Parameters<typeof targetProgress>[0]) =>
      targetProgress(role, 60, [], Q).map((t) => t.target)
    expect(of("uiux")).toEqual([6])
    expect(of("brand")).toEqual([3, 6])
    expect(of("webflow")).toEqual([3])
    expect(of("pm")).toEqual([3])
  })
  it("asks nothing when full on projects (spec test 3)", () => {
    const [t] = targetProgress("uiux", 0, [], Q)
    expect(t).toMatchObject({ target: 0, draft: false, met: true })
  })
  it("is met by one finished and a draft ready for review", () => {
    const met = (briefs: InternalBrief[]) =>
      targetProgress("uiux", 15, briefs, Q)[0].met
    expect(met([passed()])).toBe(false)
    expect(met([passed(), brief()])).toBe(false)
    expect(met([passed(), brief({ draft_ready: true })])).toBe(true)
    expect(met([passed(), passed()])).toBe(true)
  })
  it("counts five sections as a template", () => {
    const sections = Array.from({ length: 5 }, () =>
      passed({ output_type: "section" }),
    )
    const [t] = targetProgress("webflow", 20, sections, Q)
    expect(t).toMatchObject({ done: 1, met: true })
  })
  it("comes from the days without other tasks (spec section 13)", () => {
    const days = briefDays({ internalDays: 20, otherDays: 5 })
    const [t] = targetProgress("uiux", days, [], Q)
    expect(t).toMatchObject({ target: 1.5, finished: 1, draft: true })
    expect(briefDays({ internalDays: 5, otherDays: 5 })).toBe(0)
  })
  it("leaves out other kinds of work", () => {
    const [t] = targetProgress("uiux", 20, [passed({ output_type: "shot" })], Q)
    expect(t.done).toBe(0)
  })
})

describe("countsIn", () => {
  it("needs a done card with a rubric of 4.0 in that quarter", () => {
    expect(countsIn(passed(), Q)).toBe(true)
    expect(countsIn(passed({ average: 3.95 }), Q)).toBe(false)
    expect(countsIn(passed({ status: "review" }), Q)).toBe(false)
    expect(countsIn(passed({ output_type: null }), Q)).toBe(false)
    expect(countsIn(passed({ average: null, reviewed_on: null }), Q)).toBe(
      false,
    )
    expect(countsIn(passed({ reviewed_on: "2027-04-01" }), Q)).toBe(false)
  })
})

describe("scheduleOf", () => {
  const today = "2027-03-09"
  const due = (patch: Partial<InternalBrief>) =>
    scheduleOf(brief({ due_on: "2027-02-10", ...patch }), today)
  it("compares the day it was ready with the deadline", () => {
    expect(due({ submitted_on: "2027-02-10" })).toBe("on_time")
    expect(due({ submitted_on: "2027-02-11" })).toBe("late")
    expect(due({})).toBe("late")
    expect(due({ due_on: "2027-03-20" })).toBeNull()
    expect(due({ due_on: null })).toBeNull()
  })
  it("adds the paused days", () => {
    expect(due({ submitted_on: "2027-02-14", paused_days: 4 })).toBe("on_time")
    expect(due({ paused_on: "2027-02-08" })).toBeNull()
  })
  it("doesn't judge swapped or carried over work", () => {
    expect(due({ submitted_on: "2027-02-20", swapped: true })).toBeNull()
    expect(due({ submitted_on: "2027-04-05" })).toBeNull()
  })
  it("counts a month's cards", () => {
    const cards = [
      brief({ due_on: "2027-02-10", submitted_on: "2027-02-09" }),
      brief({ due_on: "2027-02-10", submitted_on: "2027-02-12" }),
      brief({ due_on: "2027-01-10", submitted_on: "2027-01-09" }),
      brief({ submitted_on: "2027-02-09" }),
    ]
    expect(scheduleCount(cards, "2027-02-01", "2027-02-28", today)).toEqual({
      onTime: 1,
      total: 2,
    })
  })
})

describe("briefNeeds", () => {
  const todo = brief({ status: "todo" })
  const free = { project: 0, internal: 5, other: 0 }
  it("keeps two in stock for UI/UX, one for the others", () => {
    expect(briefNeeds("uiux", free, [todo])).toMatchObject({
      stock: 1,
      needed: 2,
      short: true,
      idle: true,
    })
    expect(briefNeeds("brand", free, [todo]).short).toBe(false)
  })
  it("needs none when full on projects", () => {
    const full = { project: 5, internal: 0, other: 0 }
    expect(briefNeeds("uiux", full, [])).toMatchObject({
      busy: true,
      needed: 0,
      short: false,
      idle: false,
    })
  })
  it("leaves other tasks out of the stock", () => {
    const other = brief({ status: "todo", output_type: null })
    expect(briefNeeds("brand", free, [other])).toMatchObject({
      stock: 0,
      short: true,
    })
  })
  it("isn't idle with something to work on", () => {
    const website = brief({ output_type: null })
    expect(briefNeeds("uiux", free, [website]).idle).toBe(false)
    expect(briefNeeds("uiux", { ...free, other: 5 }, []).idle).toBe(false)
    expect(briefNeeds("uiux", free, [brief()]).idle).toBe(false)
    expect(briefNeeds("uiux", free, [brief({ status: "paused" })]).idle).toBe(
      false,
    )
    expect(briefNeeds("uiux", null, []).idle).toBe(false)
  })
})
