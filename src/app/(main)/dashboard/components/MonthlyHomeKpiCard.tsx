"use client"

import { ArrowUpRight } from "@/components/icons"
import { EmptyValue } from "@/components/empty-value"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import {
  isTrialMonth,
  quarterOfMonth,
} from "@/entities/performance/lib/kpi-monthly"
import {
  CategoryChip,
  TrialBadge,
} from "@/page-slices/performance/ui/kpi/monthly/CategoryChip"
import { useKpiFormat } from "@/page-slices/performance/ui/kpi/monthly/format"
import { useMonthlyKpi } from "@/page-slices/performance/ui/kpi/monthly/use-monthly-kpi"
import { Ring } from "@/page-slices/performance/ui/kpi/MyKpiView"
import { periodLabel } from "@/page-slices/performance/ui/kpi/period"
import { useT } from "@/shared/i18n/client"
import { HomeCard, HomeIconLink } from "./home-card"

/** On target is 3 out of 5: the ring turns amber below it. */
const TARGET = 60

/**
 * The member's KPI on the home page from January 2027: the latest published
 * month, its category, and the parts behind it out of 5.
 */
export function MonthlyHomeKpiCard({
  userId,
  period,
}: {
  userId: string
  period: string
}) {
  const t = useT("dashboard")
  const tk = useT("kpi")
  const tp = useT("performance")
  const f = useKpiFormat()
  const { data, isLoading } = useMonthlyKpi(userId, period)
  const published = data?.success
    ? data.data.months.filter((m) => m.publishedAt)
    : []
  const month = published.at(-1)
  const quarter =
    data?.success && month
      ? data.data.quarters.find(
          (q) => q.quarter === quarterOfMonth(month.month),
        )
      : undefined
  const quarterScore = quarter?.score ?? null
  const parts = [
    { label: tk("modeProject"), value: month?.result.project ?? null },
    { label: tk("modeInternal"), value: month?.result.internal ?? null },
    { label: tk("attitude"), value: month?.attitude ?? null },
  ]

  return (
    <HomeCard
      title={t("performanceTitle")}
      badge={<Badge variant="secondary">{periodLabel(period, tp)}</Badge>}
      actions={
        <HomeIconLink
          href={`/performance?period=${encodeURIComponent(period)}`}
          label={t("openKpi")}
        >
          <ArrowUpRight />
        </HomeIconLink>
      }
    >
      {isLoading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-heading text-kpi leading-none font-normal tabular-nums">
                {month?.result.final != null ? (
                  f.final(month.result.final)
                ) : (
                  <EmptyValue />
                )}
              </span>
              <CategoryChip score={month?.result.final ?? null} />
              {month && isTrialMonth(month.month) && <TrialBadge />}
            </div>
            <p className="text-muted-foreground text-meta">
              {!data?.success
                ? (data?.error ?? tk("loadFailed"))
                : !month
                  ? tk("homeEmpty")
                  : [
                      tk("homeCaption", { month: f.month(month.month) }),
                      quarterScore !== null &&
                        tk(quarter?.provisional ? "homeSoFar" : "homeAverage", {
                          score: f.final(quarterScore),
                        }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
            </p>
          </div>
          <dl className="border-border mt-auto grid grid-cols-3 gap-3 border-t pt-4">
            {parts.map((part) => (
              <div
                key={part.label}
                className="flex min-w-0 items-center gap-2.5"
              >
                <Ring
                  value={part.value === null ? null : part.value * 20}
                  target={TARGET}
                />
                {/* Label first for screen readers, value shown on top. */}
                <div className="flex min-w-0 flex-col-reverse">
                  <dt className="text-muted-foreground truncate text-xs">
                    {part.label}
                  </dt>
                  <dd className="text-foreground text-base tabular-nums">
                    {part.value === null ? <EmptyValue /> : f.work(part.value)}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        </>
      )}
    </HomeCard>
  )
}
