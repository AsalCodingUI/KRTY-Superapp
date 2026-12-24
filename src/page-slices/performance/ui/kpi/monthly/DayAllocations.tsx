"use client"

import {
  saveDayAllocation,
  type DayRow,
  type DayWeek,
} from "@/app/(main)/performance/actions/kpi-monthly-actions"
import { EmptyState } from "@/components/empty-state"
import { GroupedList, ListHeader, ListRow } from "@/components/grouped-list"
import { SegmentedControl } from "@/components/segmented-control"
import { TabActions } from "@/components/tab-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import {
  DAY_KINDS,
  dayFill,
  isHalfDays,
  monthsOf,
  type DayKind,
  type DaySplit,
} from "@/entities/performance/lib/kpi-monthly"
import { cn } from "@/lib/utils"
import { useT } from "@/shared/i18n/client"
import {
  RiAddLine,
  RiCheckLine,
  RiGroupLine,
  RiSubtractLine,
} from "@/shared/ui/lucide-icons"
import { useQuery } from "@tanstack/react-query"
import * as React from "react"
import { toast } from "sonner"
import { PersonCell } from "../../list"
import { performanceRead } from "../../read"
import { useKpiFormat } from "./format"
import { useRefreshMonthlyKpi } from "./use-monthly-kpi"

/** Person, the three kinds of work, how much of the week is divided. On a
 *  phone each kind gets its own line with its name in front. */
const GRID =
  "flex flex-col items-stretch gap-2 md:grid md:grid-cols-[minmax(0,1fr)_9rem_9rem_9rem_9rem] md:items-center md:gap-x-4"

const KIND_LABEL = {
  project: "kindProject",
  brief: "kindBrief",
  other: "otherTask",
} as const
const KIND_HINT = {
  project: "kindProjectHint",
  brief: "kindBriefHint",
  other: "kindOtherHint",
} as const

/** The whole month instead of one week. */
const MONTH = "month"
const NO_DAYS: DaySplit = { project: 0, brief: 0, other: 0 }

const splitOf = (week: DayWeek): DaySplit =>
  week.projectDays === null
    ? NO_DAYS
    : {
        project: week.projectDays,
        brief: (week.internalDays ?? 0) - week.otherDays,
        other: week.otherDays,
      }
const isFilled = (week: DayWeek) => week.projectDays !== null && !week.stale

/** Days with a minus and a plus. The plus stops when the week is full; typing
 *  takes half days and lets the row say it's too many. */
function DayStepper({
  value,
  rest,
  label,
  onChange,
}: {
  value: number
  /** Days of the week not divided yet. */
  rest: number
  label: string
  onChange: (value: number) => void
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  // What's being typed ("2,"); null shows the value.
  const [text, setText] = React.useState<string | null>(null)
  const step = (by: number) => {
    setText(null)
    onChange(value + by)
  }
  return (
    // The minus glyph, not its button, lines up with the column label.
    <div className="flex items-center gap-1 md:-ml-1.5">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("dayLess", { label })}
        disabled={value <= 0}
        onClick={() => step(-Math.min(1, value))}
      >
        <RiSubtractLine />
      </Button>
      <Input
        size="sm"
        inputMode="decimal"
        aria-label={label}
        className={cn(
          "w-11 text-center tabular-nums",
          value === 0 && text === null && "text-tertiary-foreground",
        )}
        value={text ?? f.days(value)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setText(e.target.value)
          const days = Number(e.target.value.trim().replace(",", "."))
          if (isHalfDays(days)) onChange(days)
        }}
        onBlur={() => setText(null)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur()
        }}
      />
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("dayMore", { label })}
        disabled={rest <= 0}
        onClick={() => step(Math.min(1, rest))}
      >
        <RiAddLine />
      </Button>
    </div>
  )
}

/** The three kinds as cells, each with its name on a phone. */
function KindCells({
  children,
}: {
  children: (kind: DayKind) => React.ReactNode
}) {
  const t = useT("kpi")
  return DAY_KINDS.map((kind) => (
    <div
      key={kind}
      className="flex items-center justify-between gap-3 md:justify-start"
    >
      <span className="text-muted-foreground md:hidden">
        {t(KIND_LABEL[kind])}
      </span>
      {children(kind)}
    </div>
  ))
}

const Days = ({ value }: { value: number }) => {
  const f = useKpiFormat()
  return (
    <span
      className={cn("tabular-nums", value === 0 && "text-tertiary-foreground")}
    >
      {f.days(value)}
    </span>
  )
}

/** One person's week: divide its working days over the three kinds of work.
 *  Saves by itself once every day has a place. */
function WeekRow({
  row,
  week,
  draft,
  onDraft,
  onSaved,
}: {
  row: DayRow
  week: DayWeek
  /** Changed, but not saved yet. */
  draft: DaySplit | undefined
  onDraft: (draft: DaySplit | undefined) => void
  onSaved: () => Promise<unknown>
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const stored = splitOf(week)
  const split = draft ?? stored
  const { total, rest, state } = dayFill(split, week.available)
  // One save at a time, in order, so the last change is the one that stays.
  const queue = React.useRef<Promise<unknown>>(Promise.resolve())
  const latest = React.useRef<DaySplit | undefined>(undefined)

  const change = (next: DaySplit) => {
    onDraft(next)
    latest.current = next
    const fill = dayFill(next, week.available)
    if (fill.state !== "full" && fill.state !== "empty") return
    queue.current = queue.current.then(async () => {
      if (latest.current !== next) return
      const result = await saveDayAllocation(
        row.id,
        week.start,
        fill.state === "empty" ? null : next.project,
        next.other,
      ).catch(() => ({ success: false, error: t("errSave") }))
      if (result.success) await onSaved()
      else toast.error(result.error ?? t("errSave"))
      // Changed again in the meantime: that one is still to be saved.
      if (latest.current === next) onDraft(undefined)
    })
  }

  const person = (
    <PersonCell
      name={row.full_name}
      avatarUrl={row.avatar_url}
      secondary={
        row.projects.length > 0 ? (
          <span title={row.projects.join(", ")}>{row.projects.join(", ")}</span>
        ) : (
          t("noProjects")
        )
      }
    />
  )
  if (week.available === 0)
    return (
      <ListRow desc className={GRID}>
        {person}
        <span className="text-tertiary-foreground md:col-span-4">
          {t("weekOff")}
        </span>
      </ListRow>
    )

  const locked = row.published || row.own
  const first: DayKind = row.projects.length > 0 ? "project" : "brief"
  return (
    <ListRow desc className={GRID}>
      {person}
      <KindCells>
        {(kind) =>
          locked ? (
            <Days value={stored[kind]} />
          ) : (
            <DayStepper
              value={split[kind]}
              rest={rest}
              label={t("dayOf", {
                kind: t(KIND_LABEL[kind]),
                name: row.full_name ?? "",
              })}
              onChange={(days) => change({ ...split, [kind]: days })}
            />
          )
        }
      </KindCells>
      <div className="flex min-w-0 flex-col items-start max-md:flex-row max-md:items-center max-md:justify-between max-md:gap-3">
        <span
          className={cn(
            "flex items-center gap-1.5 tabular-nums",
            state === "full" && "text-foreground",
            state === "empty" && "text-muted-foreground",
            state === "short" && "text-warning-ink",
            state === "over" && "text-destructive",
          )}
        >
          {state === "full" && (
            <RiCheckLine
              aria-hidden="true"
              className="text-success-ink size-3.5 shrink-0"
            />
          )}
          {t("dayTotal", { n: f.days(total), total: f.days(week.available) })}
        </span>
        {locked ? (
          <span className="text-tertiary-foreground text-meta">
            {t(row.published ? "monthClosed" : "ownDays")}
          </span>
        ) : state === "empty" ? (
          <Button
            variant="link"
            size="sm"
            className="text-meta h-auto p-0"
            onClick={() => change({ ...NO_DAYS, [first]: week.available })}
          >
            {t(first === "project" ? "allProject" : "allBrief")}
          </Button>
        ) : state === "full" ? (
          week.off > 0 && (
            <span className="text-tertiary-foreground text-meta">
              {t("daysOff", { n: week.off })}
            </span>
          )
        ) : (
          <span className="text-meta">
            {t(state === "short" ? "dayShort" : "dayOver", {
              n: f.days(Math.abs(rest)),
            })}
          </span>
        )}
      </div>
    </ListRow>
  )
}

/** One person's month so far, added up from its weeks. */
function MonthRow({ row }: { row: DayRow }) {
  const t = useT("kpi")
  const missing = row.weeks.filter(
    (w) => w.started && w.available > 0 && !isFilled(w),
  ).length
  return (
    <ListRow desc className={GRID}>
      <PersonCell name={row.full_name} avatarUrl={row.avatar_url} />
      <KindCells>
        {(kind) => (
          <Days value={row.weeks.reduce((n, w) => n + splitOf(w)[kind], 0)} />
        )}
      </KindCells>
      <span className={missing > 0 ? "text-warning-ink" : "text-foreground"}>
        {missing > 0 ? t("weeksLeft", { n: missing }) : t("weeksDone")}
      </span>
    </ListRow>
  )
}

/**
 * What everyone's working days went to, week by week: client projects,
 * briefs, or other internal tasks. Decides how the two halves of the monthly
 * score weigh, and the target for briefs (PMs and stakeholders).
 */
export function DayAllocations({
  scope,
  month,
  onMonthChange,
}: {
  /** A quarter. */
  scope: string
  month: string
  onMonthChange: (month: string) => void
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const refresh = useRefreshMonthlyKpi()
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["kpi-days", month],
    queryFn: () => performanceRead.dayAllocations(month),
    staleTime: 30_000,
  })
  const rows = data?.success ? data.data : []
  const weeks = rows[0]?.weeks ?? []
  // The weeks people still have to be filled in for.
  const isDone = (start: string) =>
    rows.every((r) =>
      r.weeks.every(
        (w) =>
          w.start !== start ||
          w.available === 0 ||
          r.published ||
          r.own ||
          isFilled(w),
      ),
    )

  // Opens on the first week with something to fill in, and stays there once
  // it's done.
  const [picked, setPicked] = React.useState<Record<string, string>>({})
  const started = weeks.filter((w) => w.started)
  const open =
    picked[month] ??
    (started.find((w) => !isDone(w.start)) ?? started.at(-1))?.start ??
    MONTH
  const loaded = weeks.length > 0
  React.useEffect(() => {
    if (loaded) setPicked((p) => (p[month] ? p : { ...p, [month]: open }))
  }, [loaded, month, open])

  // Unfinished rows survive a look at another week.
  const [drafts, setDrafts] = React.useState<
    Record<string, DaySplit | undefined>
  >({})

  return (
    <>
      <TabActions>
        <SegmentedControl
          fitContent
          value={month}
          onChange={onMonthChange}
          items={monthsOf(scope).map((m) => ({
            value: m,
            label: f.monthShort(m),
          }))}
        />
      </TabActions>
      <p className="text-muted-foreground max-w-2xl py-4 text-sm">
        {t("daysHint")}
      </p>
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner className="size-6" />
        </div>
      ) : !data?.success ? (
        <EmptyState
          title={data?.error ?? t("loadFailed")}
          placement="inner"
          action={{ label: t("retry"), onClick: () => refetch() }}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t("noMembers")}
          icon={<RiGroupLine className="size-5" />}
          placement="inner"
        />
      ) : (
        <>
          <div className="-mx-1 overflow-x-auto px-1 pb-4">
            <SegmentedControl
              fitContent
              value={open}
              onChange={(week) => setPicked((p) => ({ ...p, [month]: week }))}
              items={[
                ...weeks.map((w) => ({
                  value: w.start,
                  label: f.week(w.start, w.end),
                  disabled: !w.started,
                  trailingIcon:
                    w.started && isDone(w.start) ? RiCheckLine : undefined,
                })),
                { value: MONTH, label: t("wholeMonth") },
              ]}
            />
          </div>
          <GroupedList>
            {/* Two lines per kind, so taller than the usual header. */}
            <ListHeader grid={GRID} className="h-auto py-2 max-md:hidden">
              <span>{t("member")}</span>
              {DAY_KINDS.map((kind) => (
                <span key={kind} className="flex min-w-0 flex-col">
                  <span className="text-foreground">{t(KIND_LABEL[kind])}</span>
                  <span className="text-meta">{t(KIND_HINT[kind])}</span>
                </span>
              ))}
              <span>{t(open === MONTH ? "filledIn" : "divided")}</span>
            </ListHeader>
            {rows.map((row) => {
              const week = row.weeks.find((w) => w.start === open)
              if (!week) return <MonthRow key={row.id} row={row} />
              const key = `${row.id}:${week.start}`
              return (
                <WeekRow
                  key={key}
                  row={row}
                  week={week}
                  draft={drafts[key]}
                  onDraft={(draft) =>
                    setDrafts((d) => ({ ...d, [key]: draft }))
                  }
                  onSaved={refresh}
                />
              )
            })}
          </GroupedList>
        </>
      )}
    </>
  )
}
