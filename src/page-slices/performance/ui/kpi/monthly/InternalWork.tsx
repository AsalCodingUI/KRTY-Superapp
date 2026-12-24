"use client"

import type { InternalPerson } from "@/app/(main)/performance/actions/kpi-internal-actions"
import type { MonthlyKpi } from "@/app/(main)/performance/actions/kpi-monthly-actions"
import {
  HomeCard,
  HomeEmpty,
  HomeRow,
} from "@/app/(main)/dashboard/components/home-card"
import { EmptyState } from "@/components/empty-state"
import { EmptyValue } from "@/components/empty-value"
import { GroupedList, ListRow } from "@/components/grouped-list"
import { StatStrip } from "@/components/stat-strip"
import { Badge, type BadgeVariant } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import {
  briefDays,
  briefNeeds,
  briefsByState,
  countsIn,
  isBrief,
  needsScore,
  OUTPUT_LABELS,
  targetProgress,
  type InternalBrief,
  type TargetProgress,
} from "@/entities/performance/lib/kpi-internal"
import {
  KPI_ROLE_LABELS,
  quarterOfMonth,
  shiftDay,
  type KpiRole,
} from "@/entities/performance/lib/kpi-monthly"
import { cn } from "@/lib/utils"
import { useT } from "@/shared/i18n/client"
import type { MessageKey } from "@/shared/i18n/messages"
import { RiFileTextLine, RiGroupLine } from "@/shared/ui/lucide-icons"
import { useQuery } from "@tanstack/react-query"
import Link from "next/link"
import { ListColumns, PersonCell } from "../../list"
import { performanceRead } from "../../read"
import { quarterShort } from "../period"
import { useKpiFormat } from "./format"

const GRID = {
  people:
    "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_5rem_minmax(0,1.1fr)_minmax(0,1.3fr)_7rem]",
  waiting:
    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_14rem_8rem]",
}

export const briefHref = (brief: { task_id: string; project_id: string }) =>
  `/projects/${brief.project_id}/tasks?task=${brief.task_id}`

/** "1 dari 1,5 case study", and the draft that makes up the half. */
export function useTargetText() {
  const t = useT("kpi")
  const f = useKpiFormat()
  return (p: TargetProgress) => ({
    label: t(p.label),
    progress: t("targetProgress", {
      n: f.work(p.done),
      total: f.work(p.target),
    }),
    // Nothing left to say once enough is finished.
    draft:
      !p.draft || p.done >= p.target
        ? null
        : p.drafts > 0 && p.done >= p.finished
          ? t("draftReady")
          : p.finished > 0
            ? t("needsBoth", { n: p.finished })
            : t("needsDraft"),
  })
}

const STATE: Record<
  InternalBrief["status"],
  [BadgeVariant, MessageKey<"kpi">]
> = {
  todo: ["secondary", "stateStock"],
  in_progress: ["info", "stateActive"],
  paused: ["outline", "statePaused"],
  review: ["warning", "stateReview"],
  done: ["success", "stateDone"],
}

/** Where a card on the KPI board stands. Only a brief waits to be picked up. */
function BriefChip({ brief }: { brief: InternalBrief }) {
  const t = useT("kpi")
  const [variant, label] = STATE[brief.status]
  return (
    <Badge variant={variant}>
      {t(brief.status === "todo" && !isBrief(brief) ? "stateTodo" : label)}
    </Badge>
  )
}

/**
 * The team's internal work in a quarter (stakeholders): who has room but no
 * brief, whose stock runs low, what waits for a score, and how far everyone
 * is with the target their internal days make.
 */
export function InternalWork({ scope }: { scope: string }) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["kpi-internal", scope],
    queryFn: () => performanceRead.internalWork(scope),
    staleTime: 30_000,
  })
  if (isLoading)
    return (
      <div className="flex justify-center py-16">
        <Spinner className="size-6" />
      </div>
    )
  if (!data?.success)
    return (
      <EmptyState
        title={data?.error ?? t("loadFailed")}
        placement="inner"
        action={{ label: t("retry"), onClick: () => refetch() }}
      />
    )
  const { board, people, briefs } = data.data
  if (!board)
    return (
      <EmptyState
        title={t("noBoard")}
        description={t("noBoardHint")}
        icon={<RiFileTextLine className="size-5" />}
        placement="inner"
      />
    )

  const rows = people.map((person) => {
    const own = briefs.filter((b) => b.people.includes(person.id))
    return {
      person,
      state: briefsByState(own),
      needs: briefNeeds(person.role, person.latest, own),
      targets: targetProgress(person.role, briefDays(person), own, scope),
    }
  })
  const waiting = briefs.filter(needsScore)
  const nameOf = (id: string) => people.find((p) => p.id === id)?.full_name

  return (
    <>
      <StatStrip
        orEmpty
        items={[
          {
            key: "idle",
            label: <span title={t("idleHint")}>{t("idle")}</span>,
            value: rows.filter((r) => r.needs.idle).length,
          },
          {
            key: "stock",
            label: <span title={t("stockHint")}>{t("stockShort")}</span>,
            value: rows.filter((r) => r.needs.short).length,
          },
          {
            key: "waiting",
            label: t("waitingScore"),
            value: waiting.length,
          },
          {
            key: "finished",
            label: t("finishedQuarter"),
            value: briefs.filter((b) => countsIn(b, scope)).length,
          },
        ]}
      />
      {waiting.length > 0 && (
        <GroupedList className="mb-6">
          <ListColumns grid={GRID.waiting}>
            <span>{t("waitingScore")}</span>
            <span className="hidden md:block">{t("person")}</span>
            <span className="max-md:text-right">{t("submittedOn")}</span>
          </ListColumns>
          {waiting.map((b) => {
            const names = b.people.map(nameOf).filter(Boolean).join(", ")
            return (
              <ListRow key={b.task_id} desc className={GRID.waiting}>
                <div className="flex min-w-0 flex-col items-start">
                  <Link
                    href={briefHref(b)}
                    prefetch={false}
                    className="text-foreground max-w-full truncate outline-none after:absolute after:inset-0 focus-visible:underline"
                  >
                    {b.title}
                  </Link>
                  <span className="text-tertiary-foreground text-meta max-w-full truncate">
                    <span className="md:hidden">{names} · </span>
                    {t(
                      b.output_type
                        ? OUTPUT_LABELS[b.output_type]
                        : "otherTask",
                    )}
                  </span>
                </div>
                <span className="hidden truncate md:block">
                  {names || <EmptyValue />}
                </span>
                <span className="text-muted-foreground tabular-nums max-md:text-right">
                  {b.submitted_on ? (
                    f.dateShort(b.submitted_on)
                  ) : (
                    <EmptyValue />
                  )}
                </span>
              </ListRow>
            )
          })}
        </GroupedList>
      )}
      {rows.length === 0 ? (
        <EmptyState
          title={t("noRoles")}
          icon={<RiGroupLine className="size-5" />}
          placement="inner"
        />
      ) : (
        <GroupedList>
          <ListColumns grid={GRID.people}>
            <span>{t("member")}</span>
            <span className="hidden text-right md:block">
              {t("internalDays")}
            </span>
            <span className="hidden md:block">{t("target")}</span>
            <span>{t("now")}</span>
            <span className="hidden md:block">{t("stock")}</span>
          </ListColumns>
          {rows.map((r) => (
            <PersonRow key={r.person.id} {...r} />
          ))}
        </GroupedList>
      )}
    </>
  )
}

function PersonRow({
  person,
  state,
  needs,
  targets,
}: {
  person: InternalPerson
  state: ReturnType<typeof briefsByState>
  needs: ReturnType<typeof briefNeeds>
  targets: TargetProgress[]
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const targetText = useTargetText()
  const current = [...state.active, ...state.paused]
  const stock = needs.busy
    ? t("stockNone")
    : t("ofTotal", { n: needs.stock, total: needs.needed })
  const target =
    briefDays(person) === 0 ? (
      <span className="text-tertiary-foreground block">
        {t(person.internalDays === 0 ? "noTarget" : "noTargetOther")}
      </span>
    ) : (
      targets.map((p) => {
        const text = targetText(p)
        return (
          <span key={p.label} className="block">
            {text.label} <span className="tabular-nums">{text.progress}</span>
            {text.draft && (
              <span className="text-tertiary-foreground text-meta block">
                {text.draft}
              </span>
            )}
          </span>
        )
      })
    )
  return (
    <ListRow desc className={GRID.people}>
      <PersonCell
        name={person.full_name}
        avatarUrl={person.avatar_url}
        secondary={KPI_ROLE_LABELS[person.role]}
      />
      <span className="hidden text-right tabular-nums md:block">
        {f.days(person.internalDays)}
        {person.otherDays > 0 && (
          <span
            className="text-tertiary-foreground text-meta block"
            title={t("otherDays")}
          >
            {t("otherCount", { n: f.days(person.otherDays) })}
          </span>
        )}
      </span>
      <div className="hidden min-w-0 md:block">{target}</div>
      <div className="flex min-w-0 flex-col items-start gap-0.5">
        {current.map((b) => (
          <Link
            key={b.task_id}
            href={briefHref(b)}
            prefetch={false}
            className="text-foreground max-w-full truncate underline-offset-2 hover:underline"
          >
            {b.status === "paused"
              ? t("pausedTitle", { title: b.title })
              : b.title}
          </Link>
        ))}
        {current.length === 0 &&
          (needs.idle ? (
            <Badge variant="warning">{t("noBrief")}</Badge>
          ) : (
            <span className="text-tertiary-foreground">
              {t(needs.busy ? "fullOnProjects" : "noBrief")}
            </span>
          ))}
        <div className="text-muted-foreground text-meta max-w-full md:hidden">
          {target}
          <span className={cn(needs.short && "text-warning-ink")}>
            {t("stock")} {stock}
          </span>
        </div>
      </div>
      <span
        className={cn(
          "hidden tabular-nums md:block",
          needs.short ? "text-warning-ink" : "text-muted-foreground",
        )}
      >
        {stock}
      </span>
    </ListRow>
  )
}

/** One person's own target for the quarter and their open cards. */
export function InternalCard({
  kpi,
  month,
  role,
}: {
  kpi: MonthlyKpi
  /** The month that's open: "2027-02". */
  month: string
  role: KpiRole
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const targetText = useTargetText()
  const quarter = quarterOfMonth(month)
  const total = daysIn(kpi, quarter)
  const days = briefDays(total)
  const open = kpi.briefs.filter(
    (b) => b.status !== "done" || b.average === null,
  )
  const order = ["in_progress", "review", "done", "paused", "todo"]
  open.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))
  return (
    <HomeCard title={t("internalCard", { quarter: quarterShort(quarter) })}>
      <div className="flex flex-col">
        {days === 0 ? (
          <HomeEmpty>
            {t(total.internalDays === 0 ? "noTargetSelf" : "noTargetOtherSelf")}
          </HomeEmpty>
        ) : (
          targetProgress(role, days, kpi.briefs, quarter).map((p) => {
            const text = targetText(p)
            return (
              <HomeRow
                key={p.label}
                title={text.label}
                subtitle={
                  <span className="whitespace-normal">
                    {[
                      total.otherDays > 0
                        ? t("fromDaysOther", {
                            n: f.days(days),
                            total: f.days(total.internalDays),
                          })
                        : t("fromDays", { n: f.days(days) }),
                      text.draft,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                }
                trailing={text.progress}
              />
            )
          })
        )}
        {open.map((b) => {
          const deadline = b.due_on && shiftDay(b.due_on, b.paused_days)
          return (
            <HomeRow
              key={b.task_id}
              href={briefHref(b)}
              title={b.title}
              subtitle={[
                !isBrief(b) && t("otherTask"),
                b.stages > 0 &&
                  t("stagesDone", { n: b.stages_done, total: b.stages }),
                deadline && t("dueBy", { date: f.dateShort(deadline) }),
              ]
                .filter(Boolean)
                .join(" · ")}
              trailing={<BriefChip brief={b} />}
            />
          )
        })}
      </div>
    </HomeCard>
  )
}

/** Internal days filled in over a quarter's months, and how many of them went
 *  to other tasks. */
export function daysIn(kpi: MonthlyKpi, quarter: string) {
  const months = kpi.months.filter((m) => quarterOfMonth(m.month) === quarter)
  return {
    internalDays: months.reduce((sum, m) => sum + m.internalDays, 0),
    otherDays: months.reduce((sum, m) => sum + m.otherDays, 0),
  }
}
