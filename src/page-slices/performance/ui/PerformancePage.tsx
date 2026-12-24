"use client"

import { cn } from "@/lib/utils"
import { useSwitchEnter } from "@/components/switch-enter"
import { PageHeader } from "@/components/page-header"
import { QuarterFilter } from "@/components/quarter-filter"
import { TabNavigation, TabNavigationLink } from "@/components/tab-navigation"
import { TabActionsRow } from "@/components/tab-actions"
import { useTabRoute } from "@/shared/hooks/useTabRoute"
import { useUserProfile } from "@/shared/hooks/useUserProfile"
import { canManageByRole } from "@/shared/lib/roles"
import { useT } from "@/shared/i18n/client"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { accessLevel } from "@/shared/config/access"
import {
  monthsOf,
  usesMonthlyKpi,
} from "@/entities/performance/lib/kpi-monthly"
import { todayJakarta } from "@/entities/performance/lib/kpi-phases"
import { MonthlyKpiView } from "./kpi/monthly/MonthlyKpiView"
import { MonthlyTeamList } from "./kpi/monthly/MonthlyTeamList"
import { MyKpiView } from "./kpi/MyKpiView"
import { currentQuarter, normalizePeriod, periodYears } from "./kpi/period"
import { TeamKpiList } from "./kpi/TeamKpiList"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import dynamic from "next/dynamic"
import { ProjectKpiSheet, projectSheetHref } from "./kpi/ProjectKpiSheet"

/** Stats band + list placeholder while a tab's chunk loads (as loading.tsx). */
function TabFallback() {
  return (
    <>
      <div className="stat-strip my-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="stat-tile gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-6 w-16" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-4 h-64 w-full" />
    </>
  )
}

// KPI is the default tab and stays eager; the rest load when opened.
const loading = () => <TabFallback />
const ReviewMonitoring = dynamic(
  () => import("./review/ReviewMonitoring").then((m) => m.ReviewMonitoring),
  { loading },
)
const OneOnOne = dynamic(
  () => import("./meeting/OneOnOne").then((m) => m.OneOnOne),
  { loading },
)
const CompetencyLibrary = dynamic(
  () =>
    import("./competency/CompetencyLibrary").then((m) => m.CompetencyLibrary),
  { loading },
)

const DayAllocations = dynamic(
  () => import("./kpi/monthly/DayAllocations").then((m) => m.DayAllocations),
  { loading },
)

const WorkLog = dynamic(
  () => import("./kpi/monthly/WorkLog").then((m) => m.WorkLog),
  { loading },
)

const InternalWork = dynamic(
  () => import("./kpi/monthly/InternalWork").then((m) => m.InternalWork),
  { loading },
)

type Tab =
  | "kpi"
  | "days"
  | "work"
  | "internal"
  | "360-review"
  | "one-on-one"
  | "competency-library"

const TABS: readonly Tab[] = [
  "kpi",
  "days",
  "work",
  "internal",
  "360-review",
  "one-on-one",
  "competency-library",
]

/** The year's current quarter, or its first when it isn't this year. */
function quarterIn(year: string) {
  const now = currentQuarter()
  return now.startsWith(year) ? now : `${year}-Q1`
}

/** The month asked for if it's in the quarter, else the current or first. */
function monthIn(quarter: string, asked: string | null) {
  const months = monthsOf(quarter)
  const now = todayJakarta().slice(0, 7)
  return (
    months.find((m) => m === asked) ??
    months.find((m) => m === now) ??
    months[0]
  )
}

/**
 * Performance: KPI, 360 review and 1:1. A lead scores their team in the
 * project's "Penilaian" page.
 * One period filter for every tab, kept in the URL (?period=2026-Q4).
 * Periods from 2027 use the monthly KPI (kpi/monthly), which adds the
 * working days and work tabs for PMs and stakeholders, and internal work
 * for stakeholders.
 */
export function PerformancePage() {
  const t = useT("performance")
  const tk = useT("kpi")
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { profile, loading } = useUserProfile()
  const isAdmin = canManageByRole(profile?.role)
  const monthly = usesMonthlyKpi(normalizePeriod(searchParams.get("period")))
  const fillsKpi = monthly && accessLevel(profile) !== "employee"

  const { activeTab, setActiveTab } = useTabRoute<Tab>({
    basePath: "/performance",
    tabs: TABS,
    defaultTab: "kpi",
    preserveQuery: true,
  })
  const chosen = normalizePeriod(searchParams.get("period"))
  // Working days and works go by month and internal work by quarter, so
  // those tabs need a quarter.
  const byMonth =
    activeTab === "days" || activeTab === "work" || activeTab === "internal"
  const period =
    byMonth && chosen.endsWith("All") ? quarterIn(chosen.slice(0, 4)) : chosen
  // A new tab or period settles in (switch-enter.tsx).
  const contentRef = useSwitchEnter(`${activeTab}:${period}`)

  const setPeriod = (value: string) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set("period", value)
    params.delete("month")
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }
  const setMonth = (value: string) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set("month", value)
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }

  const tabs: { value: Tab; label: string }[] = [
    { value: "kpi", label: isAdmin ? t("teamKpi") : t("myKpi") },
    ...(fillsKpi
      ? [
          { value: "days" as Tab, label: tk("tabDays") },
          { value: "work" as Tab, label: tk("tabWork") },
        ]
      : []),
    ...(monthly && isAdmin
      ? [{ value: "internal" as Tab, label: tk("modeInternal") }]
      : []),
    ...(isAdmin ? [{ value: "360-review" as Tab, label: t("tab360") }] : []),
    // Members get 360 and 1:1 as cards on their KPI page.
    ...(isAdmin
      ? [{ value: "one-on-one" as Tab, label: t("tabOneOnOne") }]
      : []),
    ...(isAdmin
      ? [{ value: "competency-library" as Tab, label: t("tabCompetency") }]
      : []),
  ]

  if (loading || !profile) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="size-6" />
      </div>
    )
  }

  const allowed = tabs.some((item) => item.value === activeTab)
  const tab: Tab = allowed ? activeTab : "kpi"

  return (
    <div className="flex flex-col">
      <PageHeader
        title={t("pageTitle")}
        actions={
          <>
            {tab !== "competency-library" && (
              <QuarterFilter
                value={period}
                onChange={setPeriod}
                years={periodYears()}
                hideAll={byMonth}
              />
            )}
          </>
        }
      />

      {/* A member without a team has one page: no tabs. The open tab's
          actions sit on the tabs row's right (TabActions). */}
      <TabActionsRow
        tabs={
          tabs.length > 1 && (
            <TabNavigation bleed>
              {tabs.map((item) => (
                <TabNavigationLink
                  key={item.value}
                  active={tab === item.value}
                  onClick={() => setActiveTab(item.value)}
                  showLeadingIcon={false}
                >
                  {item.label}
                </TabNavigationLink>
              ))}
            </TabNavigation>
          )
        }
      >
        {/* Each tab brings its own stats band / toolbar, then the list (no
          bottom padding: the layout gives the page bottom). */}
        <div
          ref={contentRef}
          className={cn(
            // A lead's own KPI is cards, not a stats band: give them room
            // under the tabs.
            tab === "kpi" && !isAdmin && tabs.length > 1 && "pt-4",
          )}
        >
          {tab === "kpi" &&
            (isAdmin ? (
              monthly ? (
                <MonthlyTeamList scope={period} />
              ) : (
                <TeamKpiList scope={period} />
              )
            ) : monthly ? (
              <MonthlyKpiView userId={profile.id} scope={period} />
            ) : (
              <MyKpiView
                userId={profile.id}
                scope={period}
                hrefFor={(p) =>
                  projectSheetHref(
                    pathname,
                    { period },
                    { id: p.projectId, name: p.name },
                  )
                }
              />
            ))}
          {tab === "days" && (
            <DayAllocations
              scope={period}
              month={monthIn(period, searchParams.get("month"))}
              onMonthChange={setMonth}
            />
          )}
          {tab === "work" && (
            <WorkLog
              scope={period}
              month={monthIn(period, searchParams.get("month"))}
              onMonthChange={setMonth}
            />
          )}
          {tab === "internal" && <InternalWork scope={period} />}
          {tab === "360-review" && <ReviewMonitoring period={period} />}
          {tab === "one-on-one" && <OneOnOne period={period} />}
          {tab === "competency-library" && isAdmin && <CompetencyLibrary />}
        </div>
      </TabActionsRow>
      <ProjectKpiSheet defaultMember={profile.id} />
    </div>
  )
}
