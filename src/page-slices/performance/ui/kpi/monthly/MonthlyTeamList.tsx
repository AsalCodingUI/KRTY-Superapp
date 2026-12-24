"use client"

import type { MonthlyTeamRow } from "@/app/(main)/performance/actions/kpi-monthly-actions"
import { EmptyState } from "@/components/empty-state"
import { EmptyValue } from "@/components/empty-value"
import { GroupedList, ListRow } from "@/components/grouped-list"
import { Copy, Hash } from "@/components/icons"
import { StatStrip } from "@/components/stat-strip"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import {
  averageScore,
  categoryFor,
  isTrialMonth,
  KPI_ROLE_LABELS,
} from "@/entities/performance/lib/kpi-monthly"
import { todayJakarta } from "@/entities/performance/lib/kpi-phases"
import { cn } from "@/lib/utils"
import { ContextTarget, copyText, type CtxItem } from "@/shared/context-menu"
import { useT } from "@/shared/i18n/client"
import { employeeHref } from "@/shared/lib/url-params"
import { RiArrowRightSLine, RiGroupLine } from "@/shared/ui/lucide-icons"
import { useQuery } from "@tanstack/react-query"
import Link from "next/link"
import { toast } from "sonner"
import { ListColumns, PersonCell } from "../../list"
import { performanceRead } from "../../read"
import { CategoryChip, TrialBadge } from "./CategoryChip"
import { useKpiFormat } from "./format"

/** Shared column template so the header and rows line up: three months of a
 *  quarter, or the four quarters of a year. */
const GRID = {
  quarter:
    "grid grid-cols-[minmax(0,1fr)_4.5rem_1rem] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_repeat(3,3.5rem)_4.5rem_10rem_1rem] lg:grid-cols-[minmax(0,1fr)_10rem_repeat(3,3.5rem)_4.5rem_10rem_1rem]",
  year: "grid grid-cols-[minmax(0,1fr)_4.5rem_1rem] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_repeat(4,3.5rem)_4.5rem_10rem_1rem] lg:grid-cols-[minmax(0,1fr)_10rem_repeat(4,3.5rem)_4.5rem_10rem_1rem]",
}

type Cell = { key: string; score: number | null; draft: boolean }

/** A quarter's three months as they are; a year as its quarters' scores. */
function cellsOf(row: MonthlyTeamRow, year: boolean): Cell[] {
  if (!year)
    return row.months.map((m) => ({
      key: m.month,
      score: m.final,
      draft: !m.published,
    }))
  return row.quarters.map((q) => ({
    key: q.quarter,
    score: q.score,
    draft: false,
  }))
}

/** Everyone's monthly scores in a period, best average first. */
export function MonthlyTeamList({ scope }: { scope: string }) {
  const t = useT("kpi")
  const tm = useT("ctxmenu")
  const f = useKpiFormat()
  const year = scope.endsWith("All")
  const grid = year ? GRID.year : GRID.quarter
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["kpi-monthly-team", scope],
    queryFn: () => performanceRead.monthlyTeam(scope),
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
  const rows = data.data
  if (rows.length === 0)
    return (
      <EmptyState
        title={t("noMembers")}
        icon={<RiGroupLine className="size-5" />}
        placement="inner"
      />
    )

  const scored = rows.filter((r) => r.average !== null)
  const teamAverage = averageScore(rows.map((r) => r.average))
  // Months still to come aren't missing.
  const thisMonth = todayJakarta().slice(0, 7)
  const months = rows
    .flatMap((r) => r.months)
    .filter((m) => m.published || m.month < thisMonth)
  const sorted = [...rows].sort((a, b) => (b.average ?? -1) - (a.average ?? -1))
  const hrefOf = (row: MonthlyTeamRow) =>
    `${employeeHref(row)}?period=${encodeURIComponent(scope)}`

  return (
    <>
      <StatStrip
        orEmpty
        items={[
          { key: "members", label: t("member"), value: rows.length },
          {
            key: "average",
            label: t("teamAverage"),
            value: teamAverage === null ? null : f.final(teamAverage),
          },
          {
            key: "below",
            label: t("belowTarget"),
            value: scored.filter((r) =>
              ["warning", "destructive"].includes(
                categoryFor(r.average)?.tone ?? "",
              ),
            ).length,
          },
          {
            key: "published",
            label: t("publishedCount"),
            value: t("ofTotal", {
              n: months.filter((m) => m.published).length,
              total: months.length,
            }),
          },
        ]}
        aside={
          rows[0].months.every((m) => isTrialMonth(m.month)) ? (
            <TrialBadge />
          ) : null
        }
      />
      <GroupedList>
        <ListColumns grid={grid}>
          <span>{t("member")}</span>
          <span className="hidden lg:block">{t("role")}</span>
          {cellsOf(rows[0], year).map((c) => (
            <span key={c.key} className="hidden text-right md:block">
              {year ? c.key.slice(5) : f.monthShort(c.key)}
            </span>
          ))}
          <span className="text-right">
            {t(year ? "yearScore" : "quarter")}
          </span>
          <span className="hidden md:block">{t("category")}</span>
          <span />
        </ListColumns>
        {sorted.map((row) => (
          <ContextTarget
            key={row.id}
            type="kpi-member"
            id={row.id}
            label={row.full_name ?? undefined}
            href={hrefOf(row)}
            items={(): CtxItem[] => {
              const copy = async (text: string) => {
                if (await copyText(text)) toast.success(tm("copied"))
                else toast.error(tm("copyFailed"))
              }
              return [
                {
                  id: "copy-name",
                  label: tm("copyName"),
                  icon: Copy,
                  hidden: !row.full_name,
                  onSelect: () => copy(row.full_name ?? ""),
                },
                {
                  id: "copy-score",
                  label: t("copyScore"),
                  icon: Hash,
                  hidden: row.average === null,
                  onSelect: () =>
                    copy(
                      `${row.full_name ?? ""}: ${f.final(row.average ?? 0)}`,
                    ),
                },
              ].filter((item) => !item.hidden)
            }}
          >
            <ListRow className={grid}>
              <PersonCell
                name={row.full_name}
                avatarUrl={row.avatar_url}
                secondary={
                  row.disputes.length > 0 ? (
                    <span className="text-warning-ink">
                      {t("disputeMark", {
                        months: row.disputes.map(f.monthShort).join(", "),
                      })}
                    </span>
                  ) : undefined
                }
              >
                <Link
                  href={hrefOf(row)}
                  prefetch={false}
                  className="text-foreground truncate outline-none after:absolute after:inset-0 focus-visible:underline"
                  aria-label={t("kpiOf", { name: row.full_name ?? "" })}
                >
                  {row.full_name}
                </Link>
              </PersonCell>
              <div className="hidden min-w-0 lg:block">
                {row.role ? (
                  <Badge variant="secondary" className="max-w-full">
                    <span className="truncate">
                      {KPI_ROLE_LABELS[row.role]}
                    </span>
                  </Badge>
                ) : (
                  <Badge variant="warning" className="max-w-full">
                    <span className="truncate">{t("roleUnset")}</span>
                  </Badge>
                )}
              </div>
              {cellsOf(row, year).map((c) => (
                <span
                  key={c.key}
                  className={cn(
                    "hidden text-right tabular-nums md:block",
                    c.draft && "text-tertiary-foreground",
                  )}
                  title={
                    c.draft && c.score !== null ? t("draftScore") : undefined
                  }
                >
                  {c.score === null ? <EmptyValue /> : f.final(c.score)}
                  {c.draft && c.score !== null && (
                    <span className="sr-only"> ({t("draft")})</span>
                  )}
                </span>
              ))}
              <span className="text-foreground text-right tabular-nums">
                {row.average === null ? <EmptyValue /> : f.final(row.average)}
                {row.quarters.some((q) => q.provisional) && (
                  <span
                    className="text-tertiary-foreground text-meta block"
                    title={t("provisionalHint")}
                  >
                    {t("provisional")}
                  </span>
                )}
              </span>
              <div className="hidden min-w-0 md:block">
                <CategoryChip score={row.average} />
              </div>
              <RiArrowRightSLine className="text-muted-foreground size-4 shrink-0 opacity-0 transition-opacity group-hover/row:opacity-100" />
            </ListRow>
          </ContextTarget>
        ))}
      </GroupedList>
      {/* The year's score is what the owner bases the year-end reward on;
          the reward itself isn't in the app. */}
      {year && (
        <p className="text-muted-foreground text-meta mt-3">
          {t("yearScoreHint")}
        </p>
      )}
    </>
  )
}
