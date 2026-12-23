"use client"

import type {
  Delay,
  WorkLog as Log,
  WorkReview,
} from "@/app/(main)/performance/actions/kpi-inputs-actions"
import { EmptyState } from "@/components/empty-state"
import { EmptyValue } from "@/components/empty-value"
import { GroupedList, ListRow } from "@/components/grouped-list"
import { SegmentedControl } from "@/components/segmented-control"
import { StatStrip } from "@/components/stat-strip"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  averageScore,
  monthsOf,
  RUBRIC_PASS,
} from "@/entities/performance/lib/kpi-monthly"
import { useT } from "@/shared/i18n/client"
import { RiAddLine, RiFileTextLine } from "@/shared/ui/lucide-icons"
import { useQuery } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import * as React from "react"
import { ListColumns } from "../../list"
import { performanceRead } from "../../read"
import { useKpiFormat } from "./format"
import { briefHref } from "./InternalWork"
import { RubricChip } from "./RubricChip"
import { useRefreshMonthlyKpi } from "./use-monthly-kpi"

const WorkReviewDialog = dynamic(
  () => import("./WorkReviewDialog").then((m) => m.WorkReviewDialog),
  { loading: () => null },
)
const DelayDialog = dynamic(
  () => import("./DelayDialog").then((m) => m.DelayDialog),
  { loading: () => null },
)

const GRID = {
  rubric:
    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_11rem_6rem_4rem_8rem]",
  delays:
    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_11rem_6rem_5rem]",
}

/** The row's title; opens it when the viewer may change it. */
function RowTitle({
  title,
  secondary,
  href,
  onOpen,
}: {
  title: string
  href?: string
  secondary: React.ReactNode
  onOpen?: () => void
}) {
  return (
    <div className="flex min-w-0 flex-col items-start">
      {href ? (
        <Link
          href={href}
          prefetch={false}
          className="text-foreground max-w-full truncate outline-none after:absolute after:inset-0 focus-visible:underline"
        >
          {title}
        </Link>
      ) : onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className="text-foreground max-w-full truncate text-left outline-none after:absolute after:inset-0 focus-visible:underline"
        >
          {title}
        </button>
      ) : (
        <span className="text-foreground max-w-full truncate">{title}</span>
      )}
      <span className="text-tertiary-foreground text-meta max-w-full truncate">
        {secondary}
      </span>
    </div>
  )
}

/**
 * The month's works scored on the rubric, and the delays the client caused
 * (PMs and stakeholders). Both feed the monthly score: the rubric the
 * quality KPI, the delays "on time". Internal works are the KPI board's
 * scored cards; they open there.
 */
export function WorkLog({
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
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const refresh = useRefreshMonthlyKpi()
  const view = params.get("view") === "delays" ? "delays" : "rubric"
  const [editing, setEditing] = React.useState<{
    key: number
    open: boolean
    view: "rubric" | "delays"
    review: WorkReview | null
    delay: Delay | null
  }>({ key: 0, open: false, view, review: null, delay: null })
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["kpi-work", month],
    queryFn: () => performanceRead.workLog(month),
    staleTime: 30_000,
  })
  const log: Log | null = data?.success ? data.data : null

  const setView = (value: string) => {
    const next = new URLSearchParams(params)
    if (value === "delays") next.set("view", value)
    else next.delete("view")
    router.replace(`${pathname}?${next}`, { scroll: false })
  }
  const edit = (row: { review?: WorkReview; delay?: Delay } = {}) =>
    setEditing((p) => ({
      key: p.key + 1,
      open: true,
      view,
      review: row.review ?? null,
      delay: row.delay ?? null,
    }))
  const onOpenChange = (open: boolean) => setEditing((p) => ({ ...p, open }))
  const nameOf = (id: string) => log?.people.find((p) => p.id === id)?.full_name
  const own = (id: string) => log?.people.find((p) => p.id === id)?.own ?? false

  const averages = (log?.works ?? []).map((w) => w.average)
  const mean = averageScore(averages)
  const stats =
    view === "rubric"
      ? [
          {
            key: "works",
            label: t("worksReviewed"),
            value: log && log.works.length,
          },
          {
            key: "revise",
            label: t("worksToRevise"),
            value:
              log &&
              averages.filter((a) => a !== null && a < RUBRIC_PASS).length,
          },
          {
            key: "mean",
            label: t("rubricMean"),
            value: mean === null ? null : f.rubric(mean),
          },
        ]
      : [
          {
            key: "delays",
            label: t("delaysLogged"),
            value: log && log.delays.length,
          },
          {
            key: "people",
            label: t("peopleDelayed"),
            value: log && new Set(log.delays.map((d) => d.user_id)).size,
          },
        ]
  const empty = log && (view === "rubric" ? log.works : log.delays).length === 0

  return (
    <>
      <StatStrip
        orEmpty
        items={stats}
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
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <SegmentedControl
          fitContent
          value={view}
          onChange={setView}
          items={[
            { value: "rubric", label: t("viewRubric") },
            { value: "delays", label: t("viewDelays") },
          ]}
        />
        {log && !empty && (
          <Button size="sm" onClick={() => edit()}>
            <RiAddLine data-icon="inline-start" />
            {t(view === "rubric" ? "addReview" : "addDelay")}
          </Button>
        )}
      </div>
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner className="size-6" />
        </div>
      ) : !log ? (
        <EmptyState
          title={(data && !data.success && data.error) || t("loadFailed")}
          placement="inner"
          action={{ label: t("retry"), onClick: () => refetch() }}
        />
      ) : empty ? (
        <EmptyState
          title={t(view === "rubric" ? "noWorks" : "noDelays")}
          description={t(view === "rubric" ? "rubricIntro" : "delaysIntro")}
          icon={<RiFileTextLine className="size-5" />}
          placement="inner"
          action={{
            label: t(view === "rubric" ? "addReview" : "addDelay"),
            onClick: () => edit(),
          }}
        />
      ) : view === "rubric" ? (
        <GroupedList>
          <ListColumns grid={GRID.rubric}>
            <span>{t("work")}</span>
            <span className="hidden md:block">{t("person")}</span>
            <span className="hidden md:block">{t("reviewedOn")}</span>
            <span className="hidden text-right md:block">
              {t("rubricScore")}
            </span>
            <span className="max-md:text-right">{t("status")}</span>
          </ListColumns>
          {log.works.map((w) => (
            <ListRow key={w.id} desc className={GRID.rubric}>
              <RowTitle
                title={w.title}
                secondary={
                  <>
                    <span className="md:hidden">{nameOf(w.user_id)} · </span>
                    {w.project ??
                      t(w.mode === "project" ? "modeProject" : "modeInternal")}
                  </>
                }
                href={
                  w.task
                    ? briefHref({
                        task_id: w.task.id,
                        project_id: w.task.projectId,
                      })
                    : undefined
                }
                onOpen={own(w.user_id) ? undefined : () => edit({ review: w })}
              />
              <span className="hidden truncate md:block">
                {nameOf(w.user_id) ?? <EmptyValue />}
              </span>
              <span className="text-muted-foreground hidden tabular-nums md:block">
                {f.dateShort(w.reviewed_on)}
              </span>
              <span className="hidden text-right tabular-nums md:block">
                {w.average === null ? <EmptyValue /> : f.rubric(w.average)}
              </span>
              <span className="flex items-center gap-2 max-md:justify-end">
                {w.average !== null && (
                  <span className="tabular-nums md:hidden">
                    {f.rubric(w.average)}
                  </span>
                )}
                <RubricChip average={w.average} />
              </span>
            </ListRow>
          ))}
        </GroupedList>
      ) : (
        <GroupedList>
          <ListColumns grid={GRID.delays}>
            <span>{t("work")}</span>
            <span className="hidden md:block">{t("person")}</span>
            <span className="hidden md:block">{t("dueOnShort")}</span>
            <span className="text-right">{t("late")}</span>
          </ListColumns>
          {log.delays.map((d) => (
            <ListRow key={d.id} desc className={GRID.delays}>
              <RowTitle
                title={d.title}
                secondary={
                  <>
                    <span className="md:hidden">{nameOf(d.user_id)} · </span>
                    {[d.project, d.reason].filter(Boolean).join(" · ")}
                  </>
                }
                onOpen={own(d.user_id) ? undefined : () => edit({ delay: d })}
              />
              <span className="hidden truncate md:block">
                {nameOf(d.user_id) ?? <EmptyValue />}
              </span>
              <span className="text-muted-foreground hidden tabular-nums md:block">
                {f.dateShort(d.due_on)}
              </span>
              <span className="text-right tabular-nums">
                {t("daysLate", { n: d.days })}
              </span>
            </ListRow>
          ))}
        </GroupedList>
      )}
      {log && editing.key > 0 && editing.view === "rubric" && (
        <WorkReviewDialog
          key={editing.key}
          open={editing.open}
          onOpenChange={onOpenChange}
          review={editing.review}
          log={log}
          onSaved={refresh}
        />
      )}
      {log && editing.key > 0 && editing.view === "delays" && (
        <DelayDialog
          key={editing.key}
          open={editing.open}
          onOpenChange={onOpenChange}
          delay={editing.delay}
          log={log}
          onSaved={refresh}
        />
      )}
    </>
  )
}
