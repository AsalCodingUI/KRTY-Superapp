"use client"

import { employeeHref } from "@/shared/lib/url-params"
import { ArrowUpRight } from "@/components/icons"
import { EmptyValue } from "@/components/empty-value"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { RATINGS, type RatingTone } from "@/entities/performance/lib/kpi"
import { KPI_CATEGORIES } from "@/entities/performance/lib/kpi-monthly"
import {
  CategoryChip,
  ProvisionalBadge,
} from "@/page-slices/performance/ui/kpi/monthly/CategoryChip"
import { useKpiFormat } from "@/page-slices/performance/ui/kpi/monthly/format"
import { cn } from "@/lib/utils"
import { periodLabel } from "@/page-slices/performance/ui/kpi/period"
import { RatingChip } from "@/page-slices/performance/ui/kpi/RatingChip"
import { useT } from "@/shared/i18n/client"
import type { AdminDashboardData } from "../actions/dashboard-admin-actions"
import {
  HomeCard,
  HomeEmpty,
  HomeFooter,
  HomeIconLink,
  HomeRow,
} from "./home-card"

/** Segment colour per rating band (same tones as the rating chips). */
const BAND: Record<RatingTone, string> = {
  success: "bg-success",
  info: "bg-info",
  neutral: "bg-tertiary-foreground",
  warning: "bg-warning",
  destructive: "bg-destructive",
}

const DIST_KEYS = [
  "outstanding",
  "aboveExpectation",
  "meetsExpectation",
  "belowExpectation",
  "needsImprovement",
] as const

/**
 * The team's KPI on the stakeholder home, in the Kinerja page's language:
 * the average with its rating, how the team spreads over the rating bands,
 * and who needs attention. Figures are from the latest quarter with scores:
 * the monthly KPI once 2027 has published ones, else the old score.
 */
export function TeamKpiCard({ data }: { data: AdminDashboardData }) {
  const t = useT("dashboard")
  const tp = useT("performance")
  const tk = useT("kpi")
  const f = useKpiFormat()
  const monthly = data.monthlyKpi
  const avg = monthly ? monthly.average : data.teamMetrics.avgTeamPerformance
  const quarter = monthly
    ? monthly.quarter
    : data.teamMetrics.performanceQuarter
  const bands: { label: string; tone: RatingTone; count: number }[] = monthly
    ? KPI_CATEGORIES.map((c, i) => ({
        label: tk(c.label),
        tone: c.tone,
        count: monthly.counts[i],
      }))
    : RATINGS.map((r, i) => ({
        label: tp(r.label),
        tone: r.tone,
        count: data.performanceDistribution[DIST_KEYS[i]],
      }))
  const rated = bands.reduce((s, b) => s + b.count, 0)
  const attention = monthly
    ? monthly.attention
    : data.employeesNeedingAttention.map((e) => ({
        id: e.employee_id,
        name: e.employee_name,
        avatar: e.employee_avatar,
        jobTitle: e.employee_job_title,
        score: e.overall_percentage,
      }))
  const chip = (score: number | null) =>
    monthly ? <CategoryChip score={score} /> : <RatingChip score={score} />

  return (
    <HomeCard
      title={t("adminTeamPerformanceTitle")}
      badge={<Badge variant="secondary">{periodLabel(quarter, tp)}</Badge>}
      actions={
        <HomeIconLink
          href={`/performance?period=${encodeURIComponent(quarter)}`}
          label={t("openPerformance")}
        >
          <ArrowUpRight />
        </HomeIconLink>
      }
    >
      <div className="flex flex-col gap-1.5">
        <p className="text-muted-foreground text-meta">{t("adminAvgScore")}</p>
        <div className="flex items-center gap-2.5">
          <span className="text-heading text-kpi leading-none font-normal tabular-nums">
            {avg === null ? (
              <EmptyValue />
            ) : monthly ? (
              f.final(avg)
            ) : (
              Math.round(avg)
            )}
          </span>
          {chip(avg)}
          {monthly?.provisional && <ProvisionalBadge />}
        </div>
      </div>

      {rated > 0 && (
        <div className="flex flex-col gap-2.5">
          {/* The team over the rating bands, best first. */}
          <div className="flex h-2 gap-0.5">
            {bands
              .filter((b) => b.count > 0)
              .map((b) => (
                <Tooltip key={b.label}>
                  <TooltipTrigger
                    render={
                      <div
                        className={cn("h-full rounded-full", BAND[b.tone])}
                        style={{ flexGrow: b.count }}
                      />
                    }
                  />
                  <TooltipContent>
                    {b.label} · {b.count}
                  </TooltipContent>
                </Tooltip>
              ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {bands
              .filter((b) => b.count > 0)
              .map((b) => (
                <span
                  key={b.label}
                  className="text-muted-foreground flex items-center gap-1.5 text-xs"
                >
                  <span
                    aria-hidden
                    className={cn("size-1.5 rounded-full", BAND[b.tone])}
                  />
                  {b.label}
                  <span className="text-foreground tabular-nums">
                    {b.count}
                  </span>
                </span>
              ))}
          </div>
        </div>
      )}

      <div className="flex flex-col">
        <p className="text-muted-foreground text-meta pb-1">
          {t("adminNeedsAttention")}
        </p>
        {rated === 0 ? (
          <HomeEmpty>{t("adminNoData")}</HomeEmpty>
        ) : attention.length === 0 ? (
          <p className="text-tertiary-foreground text-meta py-2">
            {t("adminAllOnTrack")}
          </p>
        ) : (
          attention.slice(0, 3).map((e) => (
            <HomeRow
              key={e.id}
              href={`${employeeHref({ id: e.id, full_name: e.name })}?period=${encodeURIComponent(quarter)}`}
              leading={
                <Avatar size="md">
                  <AvatarImage src={e.avatar || undefined} />
                  <AvatarFallback>{e.name?.[0] || "?"}</AvatarFallback>
                </Avatar>
              }
              title={e.name}
              subtitle={e.jobTitle}
              trailing={chip(e.score)}
            />
          ))
        )}
      </div>

      <HomeFooter
        label={t("adminRated")}
        value={
          rated > 0
            ? t(rated === 1 ? "adminRatedCountOne" : "adminRatedCount", {
                n: rated,
              })
            : t("adminNoData")
        }
        href={`/performance?period=${encodeURIComponent(quarter)}`}
      />
    </HomeCard>
  )
}
