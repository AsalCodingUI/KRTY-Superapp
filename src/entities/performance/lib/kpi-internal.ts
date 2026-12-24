/**
 * Internal work in the monthly KPI: cards on the KPI board ("Side Task").
 * What the board's columns mean, the quarter's target, the stock of briefs
 * and the schedule. Tables and rules: migrations/kpi_internal_work.sql.
 *
 * - A card with a kind of work is a brief ("Brief KPI"). The others are
 *   other internal tasks: scored the same way, not in the stock or target.
 * - Target per quarter = base x (internal days - days on other tasks) / 20.
 *   The part under one unit is a draft that's ready for review.
 * - A card counts once it's done and its rubric is 4.0 or more, in the
 *   quarter it passed, for everyone who was on it.
 * - Unfinished cards simply go on in the next quarter; that isn't late.
 */

import type { MessageKey } from "@/shared/i18n/messages"
import {
  quarterOfMonth,
  RUBRIC_PASS,
  shiftDay,
  type KpiRole,
  type RubricScores,
} from "./kpi-monthly"

type KpiKey = MessageKey<"kpi">

export const OUTPUT_TYPES = [
  "case_study",
  "shot",
  "concept",
  "template",
  "section",
  "sop",
  "asset",
] as const
export type OutputType = (typeof OUTPUT_TYPES)[number]

export const OUTPUT_LABELS = {
  case_study: "oCaseStudy",
  shot: "oShot",
  concept: "oConcept",
  template: "oTemplate",
  section: "oSection",
  sop: "oSop",
  asset: "oAsset",
} as const satisfies Record<OutputType, KpiKey>

/** A card on the KPI board (kpi_internal_briefs in the database). */
export type InternalBrief = RubricScores & {
  task_id: string
  project_id: string
  title: string
  status: "todo" | "in_progress" | "paused" | "review" | "done"
  /** On the card; once it's scored, who got the credit. */
  people: string[]
  /** Null: another internal task, not a brief. */
  output_type: OutputType | null
  /** Made from a client's project; null until someone says. */
  from_client: boolean | null
  client_permission: boolean
  swapped: boolean
  due_on: string | null
  paused_days: number
  paused_on: string | null
  started_on: string | null
  submitted_on: string | null
  stages: number
  stages_done: number
  draft_ready: boolean
  average: number | null
  note: string | null
  reviewed_on: string | null
}

/** Does it count for the stock and the target ("Brief KPI")? */
export const isBrief = (b: Pick<InternalBrief, "output_type">) =>
  b.output_type !== null

// --- the quarter's target -----------------------------------------------------------

/** Internal days the base targets are for. */
const BASE_DAYS = 20

type Target = {
  label: KpiKey
  /** Per 20 internal days. */
  base: number
  /** What a finished piece adds. */
  counts: Partial<Record<OutputType, number>>
}

const TARGETS: Record<KpiRole, Target[]> = {
  uiux: [{ label: "oCaseStudy", base: 2, counts: { case_study: 1 } }],
  brand: [
    { label: "oCaseStudy", base: 1, counts: { case_study: 1 } },
    { label: "oShot", base: 2, counts: { shot: 1 } },
  ],
  // One template, or five sections.
  webflow: [
    { label: "oTemplate", base: 1, counts: { template: 1, section: 0.2 } },
  ],
  pm: [{ label: "oSopTemplate", base: 1, counts: { sop: 1, template: 1 } }],
}

/** Internal days left for briefs, after the ones on other tasks. */
export const briefDays = (days: { internalDays: number; otherDays: number }) =>
  Math.max(0, days.internalDays - days.otherDays)

/** Two decimals: thirds of a day never add up exactly. */
const tidy = (n: number) => Math.round(n * 100) / 100

export type TargetProgress = {
  label: KpiKey
  /** 1.5 */
  target: number
  /** Of which finished: 1. */
  finished: number
  /** ...and one draft ready for review for the rest. */
  draft: boolean
  done: number
  drafts: number
  met: boolean
}

/** Did this brief count, in this quarter? */
export function countsIn(brief: InternalBrief, quarter: string) {
  return (
    isBrief(brief) &&
    brief.status === "done" &&
    brief.average !== null &&
    brief.average >= RUBRIC_PASS &&
    brief.reviewed_on !== null &&
    quarterOfMonth(brief.reviewed_on.slice(0, 7)) === quarter
  )
}

/** A quarter's targets for these brief days, and how far their cards are. */
export function targetProgress(
  role: KpiRole,
  days: number,
  briefs: InternalBrief[],
  quarter: string,
): TargetProgress[] {
  return TARGETS[role].map(({ label, base, counts }) => {
    const target = tidy((base * days) / BASE_DAYS)
    const finished = Math.floor(target)
    const draft = target > finished
    const worth = (b: InternalBrief) =>
      b.output_type ? (counts[b.output_type] ?? 0) : 0
    const done = tidy(
      briefs
        .filter((b) => countsIn(b, quarter))
        .reduce((sum, b) => sum + worth(b), 0),
    )
    const drafts = briefs.filter(
      (b) => worth(b) > 0 && b.status !== "done" && b.draft_ready,
    ).length
    return {
      label,
      target,
      finished,
      draft,
      done,
      drafts,
      met: done >= target || (done >= finished && (!draft || drafts > 0)),
    }
  })
}

// --- schedule ----------------------------------------------------------------------------

/**
 * Was it ready on time? Null when that isn't judged: no deadline, not ready
 * yet, swapped because the client said no, or carried over to a next
 * quarter. Paused days move the deadline.
 */
export function scheduleOf(
  brief: InternalBrief,
  today: string,
): "on_time" | "late" | null {
  if (!brief.due_on || brief.swapped) return null
  if (!brief.submitted_on && brief.paused_on) return null
  const deadline = shiftDay(brief.due_on, brief.paused_days)
  const day = brief.submitted_on ?? today
  if (day <= deadline) return brief.submitted_on ? "on_time" : null
  return quarterOfMonth(day.slice(0, 7)) ===
    quarterOfMonth(deadline.slice(0, 7))
    ? "late"
    : null
}

/** How many of the cards handed in between two days were on time. */
export function scheduleCount(
  briefs: InternalBrief[],
  from: string,
  to: string,
  today: string,
) {
  const judged = briefs
    .filter(
      (b) =>
        b.submitted_on !== null &&
        b.submitted_on >= from &&
        b.submitted_on <= to,
    )
    .map((b) => scheduleOf(b, today))
    .filter((s) => s !== null)
  return {
    onTime: judged.filter((s) => s === "on_time").length,
    total: judged.length,
  }
}

// --- stock -----------------------------------------------------------------------------------

/** Briefs someone should have waiting. */
export const stockNeeded = (role: KpiRole) => (role === "uiux" ? 2 : 1)

/** Someone's cards by what's happening with them. */
export function briefsByState(briefs: InternalBrief[]) {
  return {
    stock: briefs.filter((b) => b.status === "todo" && isBrief(b)),
    active: briefs.filter((b) => b.status === "in_progress"),
    paused: briefs.filter((b) => b.status === "paused"),
    /** Handed in, but without a score. */
    waiting: briefs.filter(needsScore),
  }
}

export const needsScore = (b: InternalBrief) =>
  (b.status === "review" || b.status === "done") && b.average === null

/**
 * Where someone stands: `days` is their latest filled-in week. Nothing
 * filled in counts as having room, so a brief is asked for.
 */
export function briefNeeds(
  role: KpiRole,
  days: { project: number; internal: number; other: number } | null,
  briefs: InternalBrief[],
) {
  const { stock, active, paused } = briefsByState(briefs)
  // Full on client work: no new briefs needed.
  const busy = days !== null && days.internal === 0 && days.project > 0
  return {
    busy,
    /** Has days for a brief, and nothing to work on. */
    idle:
      days !== null &&
      days.internal > days.other &&
      active.length === 0 &&
      paused.length === 0,
    stock: stock.length,
    needed: busy ? 0 : stockNeeded(role),
    short: !busy && stock.length < stockNeeded(role),
  }
}
