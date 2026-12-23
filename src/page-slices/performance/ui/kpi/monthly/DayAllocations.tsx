"use client"

import {
  saveDayAllocation,
  type DayRow,
  type DayWeek,
} from "@/app/(main)/performance/actions/kpi-monthly-actions"
import { EmptyState } from "@/components/empty-state"
import { EmptyValue } from "@/components/empty-value"
import { GroupedList, ListRow } from "@/components/grouped-list"
import { SegmentedControl } from "@/components/segmented-control"
import { StatStrip } from "@/components/stat-strip"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { monthsOf, splitIsValid } from "@/entities/performance/lib/kpi-monthly"
import { cn } from "@/lib/utils"
import { useT } from "@/shared/i18n/client"
import { RiGroupLine } from "@/shared/ui/lucide-icons"
import { useQuery } from "@tanstack/react-query"
import * as React from "react"
import { toast } from "sonner"
import { ListColumns, PersonCell } from "../../list"
import { performanceRead } from "../../read"
import { useKpiFormat } from "./format"
import { useRefreshMonthlyKpi } from "./use-monthly-kpi"

/** A month has four to six weeks (cut at its edges). */
const GRID: Record<number, string> = {
  4: "grid grid-cols-[minmax(0,1fr)_repeat(4,6rem)_4rem_4rem] items-center gap-x-4",
  5: "grid grid-cols-[minmax(0,1fr)_repeat(5,6rem)_4rem_4rem] items-center gap-x-4",
  6: "grid grid-cols-[minmax(0,1fr)_repeat(6,6rem)_4rem_4rem] items-center gap-x-4",
}

/** "2,5" or "2.5" → 2.5; empty → null; anything else → NaN. */
function parseDays(text: string) {
  const value = text.trim().replace(",", ".")
  return value === "" ? null : Number(value)
}

/** One week of one person: project days out of the days they have. */
function WeekCell({
  row,
  week,
  onSaved,
}: {
  row: DayRow
  week: DayWeek
  onSaved: () => Promise<unknown>
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const stored = week.projectDays === null ? "" : f.days(week.projectDays)
  const [text, setText] = React.useState(stored)
  const [saving, setSaving] = React.useState(false)
  React.useEffect(() => setText(stored), [stored])

  if (week.available === 0)
    return <span className="text-tertiary-foreground">{t("weekOff")}</span>
  if (!week.started || row.published || row.own)
    return (
      <span
        className="tabular-nums"
        title={!week.started ? t("weekLater") : undefined}
      >
        {week.projectDays === null ? <EmptyValue /> : stored}
      </span>
    )

  const save = async () => {
    const days = parseDays(text)
    if (days === week.projectDays && !week.stale) return setText(stored)
    if (
      days !== null &&
      !splitIsValid(days, week.available - days, week.available)
    ) {
      toast.error(t("errSplit", { n: week.available }))
      return setText(stored)
    }
    setSaving(true)
    const result = await saveDayAllocation(row.id, week.start, days).catch(
      () => ({ success: false, error: t("errSave") }),
    )
    if (result.success) await onSaved()
    else {
      toast.error(result.error ?? t("errSave"))
      setText(stored)
    }
    setSaving(false)
  }

  return (
    <div className="flex items-center gap-2">
      <Input
        size="sm"
        inputMode="decimal"
        className="w-11 text-center tabular-nums"
        value={text}
        readOnly={saving}
        aria-label={t("weekOf", {
          name: row.full_name ?? "",
          week: f.week(week.start, week.end),
        })}
        aria-invalid={week.stale || undefined}
        title={week.stale ? t("weekStale", { n: week.available }) : undefined}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur()
        }}
      />
      <span
        className={cn(
          "text-meta whitespace-nowrap tabular-nums",
          week.stale ? "text-warning-ink" : "text-tertiary-foreground",
        )}
      >
        {t("outOfDays", { n: week.available })}
      </span>
    </div>
  )
}

/**
 * How many days each person worked on projects, week by week; the rest of
 * the week counts as internal. Decides how the two halves of the monthly
 * score weigh (PMs and stakeholders).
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

  // Weeks that should have days by now.
  const due = rows.flatMap((r) =>
    r.weeks.filter((w) => w.started && w.available > 0),
  )
  const filled = due.filter((w) => w.projectDays !== null && !w.stale).length
  const free = rows.filter((r) => {
    const last = r.weeks.filter((w) => w.projectDays !== null).at(-1)
    return last?.projectDays === 0
  }).length
  const grid = GRID[rows[0]?.weeks.length ?? 5] ?? GRID[5]

  return (
    <>
      <StatStrip
        orEmpty
        items={[
          {
            key: "filled",
            label: t("filledWeeks"),
            value: due.length
              ? t("ofTotal", { n: filled, total: due.length })
              : null,
          },
          {
            key: "free",
            label: <span title={t("peopleFreeHint")}>{t("peopleFree")}</span>,
            value: rows.length ? free : null,
          },
        ]}
        aside={
          <SegmentedControl
            fitContent
            value={month}
            onChange={onMonthChange}
            items={monthsOf(scope).map((m) => ({
              value: m,
              label: f.monthShort(m),
            }))}
          />
        }
      />
      <p className="text-muted-foreground text-meta pb-3">{t("daysHint")}</p>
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
        <div className="max-lg:overflow-x-auto">
          <GroupedList className="max-lg:min-w-[58rem]">
            <ListColumns grid={grid}>
              <span>{t("member")}</span>
              {rows[0].weeks.map((w) => (
                <span key={w.start}>{f.week(w.start, w.end)}</span>
              ))}
              <span className="text-right">{t("totalProject")}</span>
              <span className="text-right">{t("totalInternal")}</span>
            </ListColumns>
            {rows.map((row) => {
              const sum = (key: "projectDays" | "internalDays") =>
                row.weeks.reduce((n, w) => n + (w[key] ?? 0), 0)
              return (
                <ListRow key={row.id} desc className={grid}>
                  <PersonCell
                    name={row.full_name}
                    avatarUrl={row.avatar_url}
                    secondary={
                      row.published ? (
                        t("monthClosed")
                      ) : row.own ? (
                        t("ownDays")
                      ) : row.projects.length > 0 ? (
                        <span title={row.projects.join(", ")}>
                          {row.projects.join(", ")}
                        </span>
                      ) : (
                        t("noProjects")
                      )
                    }
                  />
                  {row.weeks.map((week) => (
                    <WeekCell
                      key={week.start}
                      row={row}
                      week={week}
                      onSaved={refresh}
                    />
                  ))}
                  <span className="text-right tabular-nums">
                    {f.days(sum("projectDays"))}
                  </span>
                  <span className="text-right tabular-nums">
                    {f.days(sum("internalDays"))}
                  </span>
                </ListRow>
              )
            })}
          </GroupedList>
        </div>
      )}
    </>
  )
}
