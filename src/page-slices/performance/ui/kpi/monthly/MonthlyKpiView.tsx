"use client"

import type {
  Delay,
  Dispute,
  WorkReview,
} from "@/app/(main)/performance/actions/kpi-inputs-actions"
import { briefDays } from "@/entities/performance/lib/kpi-internal"
import {
  publishMonthlyScore,
  withdrawMonthlyScore,
  type MonthItem,
  type MonthKpi,
  type MonthlyKpi,
} from "@/app/(main)/performance/actions/kpi-monthly-actions"
import {
  HomeCard,
  HomeEmpty,
  HomeRow,
} from "@/app/(main)/dashboard/components/home-card"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { EmptyValue, orEmpty } from "@/components/empty-value"
import { surfaceClassName } from "@/components/panel"
import { SegmentedControl } from "@/components/segmented-control"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  isTrialMonth,
  KPI_MODES,
  quarterOfMonth,
  type KpiMode,
} from "@/entities/performance/lib/kpi-monthly"
import { todayJakarta } from "@/entities/performance/lib/kpi-phases"
import { cn } from "@/lib/utils"
import { useT } from "@/shared/i18n/client"
import { RiErrorWarningLine } from "@/shared/ui/lucide-icons"
import dynamic from "next/dynamic"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import * as React from "react"
import { toast } from "sonner"
import { MyOneOnOneCard } from "../../meeting/MyOneOnOne"
import { My360Actions, Their360Actions } from "../../review/MyReview"
import { ScoreGauge } from "../MyKpiView"
import { quarterShort } from "../period"
import { CategoryChip, ProvisionalBadge, TrialBadge } from "./CategoryChip"
import { DisputeButton, DisputesCard } from "./Disputes"
import { useKpiFormat } from "./format"
import { briefHref, InternalCard, daysIn } from "./InternalWork"
import { RubricChip } from "./RubricChip"
import { useMonthlyKpi, useRefreshMonthlyKpi } from "./use-monthly-kpi"

const SelfScoreSheet = dynamic(
  () => import("./SelfScoreSheet").then((m) => m.SelfScoreSheet),
  { loading: () => null },
)
const MonthlyScoreSheet = dynamic(
  () => import("./MonthlyScoreSheet").then((m) => m.MonthlyScoreSheet),
  { loading: () => null },
)

/** The month to open on: the member's latest published one, else the latest
 *  that has begun. */
function defaultMonth(months: MonthKpi[], staff: boolean) {
  const published = months.filter((m) => m.publishedAt)
  const started = months.filter((m) => m.started)
  return (staff ? null : published.at(-1)) ?? started.at(-1) ?? months[0]
}

/**
 * One person's monthly KPI: the month's score, what it's made of, and the
 * 360 and 1:1 next to it. The member sees published months only; a
 * stakeholder (variant "stakeholder") also scores and publishes here.
 */
export function MonthlyKpiView({
  userId,
  scope,
  variant = "self",
  name = "",
}: {
  userId: string
  scope: string
  variant?: "self" | "stakeholder"
  /** The person's first name (stakeholder variant). */
  name?: string
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const staff = variant === "stakeholder"
  const { data, isLoading, refetch } = useMonthlyKpi(userId, scope)
  const refresh = useRefreshMonthlyKpi()

  if (isLoading)
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-40 rounded-full" />
        <Skeleton className="rounded-card h-44 w-full" />
        <Skeleton className="rounded-card h-72 w-full" />
      </div>
    )
  if (!data?.success)
    return (
      <section className={cn(surfaceClassName, "p-surface")}>
        <HomeEmpty>{data?.error ?? t("loadFailed")}</HomeEmpty>
        <div className="flex justify-center pb-4">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            {t("retry")}
          </Button>
        </div>
      </section>
    )
  const kpi = data.data
  if (scope.endsWith("All")) return <YearOverview kpi={kpi} />

  const month =
    kpi.months.find((m) => m.month === params.get("month") && m.started) ??
    defaultMonth(kpi.months, staff)
  const setMonth = (value: string) => {
    const next = new URLSearchParams(params)
    next.set("month", value)
    router.replace(`${pathname}?${next}`, { scroll: false })
  }

  const inMonth = (day: string) => day.startsWith(month.month)
  const works = kpi.works.filter((w) => inMonth(w.reviewed_on))
  const delays = kpi.delays.filter((d) => inMonth(d.due_on))
  const disputes = kpi.disputes.filter((d) => d.month === month.month)

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl
        fitContent
        value={month.month}
        onChange={setMonth}
        items={kpi.months.map((m) => ({
          value: m.month,
          label: f.monthShort(m.month),
          disabled: !m.started,
        }))}
      />
      <Hero
        kpi={kpi}
        month={month}
        staff={staff}
        name={name}
        works={works}
        delays={delays}
        disputes={disputes}
      />
      <DisputesCard
        disputes={disputes}
        staff={staff}
        name={name}
        onSaved={refresh}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {KPI_MODES.map((mode) => (
          <ModeCard key={mode} mode={mode} month={month} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <HomeCard
          title={t("attitude")}
          actions={
            <ScoreValue
              score={month.attitude}
              published={Boolean(month.publishedAt)}
            />
          }
        >
          <p className="text-muted-foreground text-meta">
            {t("attitudeTarget")}
          </p>
          {month.attitudeNote && (
            <p className="text-sm whitespace-pre-line">{month.attitudeNote}</p>
          )}
        </HomeCard>
        <QuarterCard kpi={kpi} month={month}>
          {staff ? (
            <Their360Actions userId={userId} period={scope} />
          ) : (
            <My360Actions period={scope} />
          )}
        </QuarterCard>
        <MyOneOnOneCard
          period={scope}
          subject={staff ? { id: userId, name } : undefined}
        />
      </div>
      <div
        className={cn(
          "grid grid-cols-1 gap-4",
          (month.role || month.bonuses.length > 0) && "lg:grid-cols-2",
        )}
      >
        {month.role && (
          <InternalCard kpi={kpi} month={month.month} role={month.role} />
        )}
        <WorkCard works={works} delays={delays} />
        {month.bonuses.length > 0 && (
          <HomeCard title={t("bonus")}>
            <div className="flex flex-col">
              {month.bonuses.map((b, i) => (
                <HomeRow
                  key={i}
                  title={<span className="whitespace-normal">{b.reason}</span>}
                  trailing={t("bonusPoints", { n: b.points })}
                />
              ))}
            </div>
          </HomeCard>
        )}
      </div>
    </div>
  )
}

/** The quarter's score: its months for 90%, the 360 for 10%. */
function QuarterCard({
  kpi,
  month,
  children,
}: {
  kpi: MonthlyKpi
  month: MonthKpi
  children: React.ReactNode
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const id = quarterOfMonth(month.month)
  const quarter = kpi.quarters.find((q) => q.quarter === id)
  const review = quarter?.review360 ?? null
  return (
    <HomeCard
      title={t("quarterTitle", { quarter: quarterShort(id) })}
      badge={quarter?.provisional && <ProvisionalBadge />}
      actions={
        <span className="text-heading text-stat tabular-nums">
          {quarter?.score == null ? <EmptyValue /> : f.final(quarter.score)}
        </span>
      }
    >
      <div className="flex flex-col">
        <HomeRow
          title={t("quarterMonths")}
          subtitle={t("quarterWeight", { n: review === null ? 100 : 90 })}
          trailing={
            quarter?.months == null ? <EmptyValue /> : f.final(quarter.months)
          }
        />
        <HomeRow
          title={t("quarterReview")}
          subtitle={
            review === null
              ? t("quarterReviewNone")
              : t("quarterReviewWeight", { score: f.rubric(review) })
          }
          trailing={review === null ? <EmptyValue /> : f.final(review * 20)}
        />
      </div>
      {children}
    </HomeCard>
  )
}

/** The works reviewed and the delays not to count, behind the score. */
function WorkCard({ works, delays }: { works: WorkReview[]; delays: Delay[] }) {
  const t = useT("kpi")
  const f = useKpiFormat()
  return (
    <HomeCard title={t("worksCard")}>
      {works.length + delays.length === 0 ? (
        <HomeEmpty>{t("worksCardEmpty")}</HomeEmpty>
      ) : (
        <div className="flex flex-col">
          {works.map((w) => (
            <HomeRow
              key={w.id}
              title={
                w.task ? (
                  <Link
                    href={briefHref({
                      task_id: w.task.id,
                      project_id: w.task.projectId,
                    })}
                    prefetch={false}
                    className="underline-offset-2 hover:underline"
                  >
                    {w.title}
                  </Link>
                ) : w.link ? (
                  <a
                    href={w.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline-offset-2 hover:underline"
                  >
                    {w.title}
                  </a>
                ) : (
                  w.title
                )
              }
              subtitle={
                <span className="whitespace-normal">
                  {[
                    w.project ??
                      t(w.mode === "project" ? "modeProject" : "modeInternal"),
                    f.dateShort(w.reviewed_on),
                  ].join(" · ")}
                  {w.note && (
                    <span className="text-foreground block pt-0.5">
                      {w.note}
                    </span>
                  )}
                </span>
              }
              trailing={
                <>
                  {w.average !== null && <span>{f.rubric(w.average)}</span>}
                  <RubricChip average={w.average} />
                </>
              }
            />
          ))}
          {delays.map((d) => (
            <HomeRow
              key={d.id}
              title={d.title}
              subtitle={
                <span className="whitespace-normal">
                  {[d.project, d.reason].filter(Boolean).join(" · ")}
                </span>
              }
              trailing={
                <span className="text-muted-foreground text-meta">
                  {t("delayRow", { n: d.days })}
                </span>
              }
            />
          ))}
        </div>
      )}
    </HomeCard>
  )
}

/** The month's score, where it comes from, and what's next. */
function Hero({
  kpi,
  month,
  staff,
  name,
  works,
  delays,
  disputes,
}: {
  kpi: MonthlyKpi
  month: MonthKpi
  staff: boolean
  name: string
  /** The month's own. */
  works: WorkReview[]
  delays: Delay[]
  disputes: Dispute[]
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const label = f.month(month.month)
  const published = Boolean(month.publishedAt)
  const { final, work } = month.result
  const quarter = quarterShort(quarterOfMonth(month.month))
  const done = kpi.months.filter((m) => m.publishedAt)
  const quarterKpi = kpi.quarters.find(
    (q) => q.quarter === quarterOfMonth(month.month),
  )
  const average = quarterKpi?.score ?? null
  const ready = final !== null && month.weeksMissing === 0

  const bonus = month.bonuses.reduce((sum, b) => sum + b.points, 0)

  const figures = [
    { label: t("workResult"), value: work === null ? null : f.work(work) },
    {
      label: t("attitude"),
      value: month.attitude === null ? null : f.work(month.attitude),
    },
    { label: t("projectDays"), value: f.days(month.projectDays) },
    { label: t("internalDays"), value: f.days(month.internalDays) },
    ...(bonus > 0
      ? [{ label: t("bonus"), value: t("bonusPoints", { n: bonus }) }]
      : []),
  ]

  return (
    <section
      className={cn(
        surfaceClassName,
        "flex min-w-0 flex-col gap-6 p-6 md:flex-row md:items-center md:gap-10",
      )}
    >
      <ScoreGauge
        score={final}
        value={final === null ? undefined : f.final(final)}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <CategoryChip score={final} />
          {isTrialMonth(month.month) && <TrialBadge />}
          {staff && (
            <Badge variant={published ? "secondary" : "outline"}>
              {month.publishedAt
                ? t("publishedOn", { date: f.date(month.publishedAt) })
                : t("draft")}
            </Badge>
          )}
        </div>
        <p className="text-heading text-lg leading-snug font-normal text-balance">
          {t(
            published
              ? "scoreOf"
              : !staff
                ? "waitingSelf"
                : ready
                  ? "readyStaff"
                  : "waitingStaff",
            { month: label },
          )}
        </p>
        {average !== null && (
          <p className="text-muted-foreground text-meta">
            {t(quarterKpi?.provisional ? "quarterSoFar" : "quarterAverage", {
              quarter,
              score: f.final(average),
              n: done.length,
            })}
          </p>
        )}
        {!staff && (
          <OwnActions month={month} label={label} disputes={disputes} />
        )}
        {staff && (
          <StaffActions
            kpi={kpi}
            month={month}
            works={works}
            delays={delays}
            name={name}
            label={label}
            ready={ready}
          />
        )}
      </div>
      <dl className="grid shrink-0 grid-cols-2 gap-x-8 gap-y-4">
        {figures.map((item) => (
          <div key={item.label} className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground text-meta">{item.label}</dt>
            <dd className="text-heading text-stat tabular-nums">
              {orEmpty(item.value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Before the score is out: scoring oneself. After: contesting it. */
function OwnActions({
  month,
  label,
  disputes,
}: {
  month: MonthKpi
  label: string
  disputes: Dispute[]
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const refresh = useRefreshMonthlyKpi()
  const [form, setForm] = React.useState({ open: false, key: 0 })

  if (month.publishedAt) {
    const contested = disputes.some(
      (d) =>
        Date.parse(d.score_published_at) === Date.parse(month.publishedAt!),
    )
    if (contested || !month.disputeUntil || todayJakarta() > month.disputeUntil)
      return null
    return (
      <div className="flex flex-col items-start gap-2 pt-1">
        <p className="text-muted-foreground text-meta">
          {t("disputeUntil", { date: f.date(month.disputeUntil) })}
        </p>
        <DisputeButton month={month.month} label={label} onSaved={refresh} />
      </div>
    )
  }
  if (!month.role || !month.started) return null
  return (
    <div className="pt-2">
      <Button
        size="sm"
        onClick={() => setForm((p) => ({ open: true, key: p.key + 1 }))}
      >
        {t(month.items.some((i) => i.self !== null) ? "selfEdit" : "selfFill")}
      </Button>
      {form.key > 0 && (
        <SelfScoreSheet
          key={form.key}
          open={form.open}
          onOpenChange={(open) => setForm((p) => ({ ...p, open }))}
          kpi={month}
          onSaved={refresh}
        />
      )}
    </div>
  )
}

/** What's still missing, then: score, publish, or withdraw. */
function StaffActions({
  kpi,
  month,
  works,
  delays,
  name,
  label,
  ready,
}: {
  kpi: MonthlyKpi
  month: MonthKpi
  works: WorkReview[]
  delays: Delay[]
  name: string
  label: string
  ready: boolean
}) {
  const t = useT("kpi")
  const refresh = useRefreshMonthlyKpi()
  const [form, setForm] = React.useState({ open: false, key: 0 })
  const [asking, setAsking] = React.useState(false)
  const published = Boolean(month.publishedAt)
  // Kept while the dialog fades out, so its text doesn't flip.
  const [action, setAction] = React.useState<"publish" | "withdraw">("publish")

  if (!month.role)
    return <p className="text-warning-ink text-meta">{t("errNoRole")}</p>

  const ask = (next: "publish" | "withdraw") => {
    setAction(next)
    setAsking(true)
  }
  const run = async () => {
    const act =
      action === "publish" ? publishMonthlyScore : withdrawMonthlyScore
    const result = await act(kpi.employee.id, month.month).catch(() => ({
      success: false,
      error: t("errSave"),
    }))
    if (!result.success) toast.error(result.error ?? t("errSave"))
    else toast.success(t(action === "publish" ? "published" : "withdrawn"))
    await refresh()
  }

  const gaps = published
    ? []
    : [
        month.weeksMissing > 0 && {
          key: "weeks",
          text: t("gapWeeks", { n: month.weeksMissing }),
          href: `/performance/days?period=${quarterOfMonth(month.month)}&month=${month.month}`,
        },
        ...month.result.gaps
          // Weeks to fill in already say why there are no days.
          .filter((g) => g !== "days" || month.weeksMissing === 0)
          .map((g) => ({
            key: g,
            text: t(
              (
                {
                  days: "gapDays",
                  project: "gapProject",
                  internal: "gapInternal",
                  attitude: "gapAttitude",
                } as const
              )[g],
            ),
            href: null,
          })),
      ].filter((g) => g !== false)

  return (
    <>
      {gaps.length > 0 && (
        <ul aria-label={t("stillMissing")} className="flex flex-col gap-1 pt-1">
          {gaps.map((g) => (
            <li
              key={g.key}
              className="text-muted-foreground text-meta flex items-center gap-1.5"
            >
              <RiErrorWarningLine className="text-warning size-3.5 shrink-0" />
              <span>{g.text}</span>
              {g.href && (
                <Link
                  href={g.href}
                  prefetch={false}
                  className="text-foreground underline underline-offset-2"
                >
                  {t("openDays")}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2 pt-2">
        {published ? (
          <Button variant="outline" size="sm" onClick={() => ask("withdraw")}>
            {t("withdraw")}
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              variant={ready ? "outline" : "default"}
              onClick={() => setForm((p) => ({ open: true, key: p.key + 1 }))}
            >
              {t(
                month.items.some((i) => i.score !== null)
                  ? "editScores"
                  : "fillScores",
              )}
            </Button>
            {ready && (
              <Button size="sm" onClick={() => ask("publish")}>
                {t("publish")}
              </Button>
            )}
          </>
        )}
      </div>
      {form.key > 0 && (
        <MonthlyScoreSheet
          key={form.key}
          open={form.open}
          onOpenChange={(open) => setForm((p) => ({ ...p, open }))}
          person={kpi.employee}
          kpi={month}
          internal={{
            briefs: kpi.briefs,
            days: briefDays(daysIn(kpi, quarterOfMonth(month.month))),
          }}
          works={works}
          delays={delays}
          onSaved={refresh}
        />
      )}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        onConfirm={run}
        title={t(action === "publish" ? "publishTitle" : "withdrawTitle", {
          month: label,
          name,
        })}
        description={t(
          action === "publish" ? "publishDescription" : "withdrawDescription",
          { name },
        )}
        confirmText={t(action)}
        variant={action === "withdraw" ? "destructive" : "default"}
      />
    </>
  )
}

/** "4 / 5"; not assessed once it's published, a dash before. */
function ScoreValue({
  score,
  published,
}: {
  score: number | null
  published: boolean
}) {
  const t = useT("kpi")
  if (score === null)
    return published ? (
      <span className="text-tertiary-foreground text-meta whitespace-nowrap">
        {t("notAssessed")}
      </span>
    ) : (
      <EmptyValue />
    )
  return (
    <span
      className="text-foreground text-sm tabular-nums"
      role="img"
      aria-label={t("outOf5", { n: score })}
    >
      {score}
      <span className="text-tertiary-foreground"> / 5</span>
    </span>
  )
}

function ItemRow({ item, published }: { item: MonthItem; published: boolean }) {
  const t = useT("kpi")
  return (
    <HomeRow
      title={item.label ? t(item.label) : item.key}
      subtitle={
        // Targets and notes are there to be read: they wrap.
        <span className="whitespace-normal">
          {item.target && t(item.target)}
          <span className="block sm:hidden">
            {t("weight", { n: item.weight })}
          </span>
          {item.note && (
            <span className="text-foreground block pt-0.5">{item.note}</span>
          )}
          {(item.self !== null || item.selfNote) && (
            <span className="block pt-0.5">
              {[
                item.self !== null && t("selfScore", { n: item.self }),
                item.selfNote,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
        </span>
      }
      trailing={
        <>
          <span className="text-tertiary-foreground text-meta max-sm:hidden">
            {t("weight", { n: item.weight })}
          </span>
          <span className="text-right sm:w-22">
            <ScoreValue
              score={item.score}
              published={published || Boolean(item.skipped)}
            />
          </span>
        </>
      }
    />
  )
}

function ModeCard({ mode, month }: { mode: KpiMode; month: MonthKpi }) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const days = mode === "project" ? month.projectDays : month.internalDays
  const total = month.projectDays + month.internalDays
  const score = month.result[mode]
  const items = month.items.filter((i) => i.mode === mode)
  const unused = days === 0 && total > 0 && month.weeksMissing === 0
  return (
    <HomeCard
      title={t(mode === "project" ? "modeProject" : "modeInternal")}
      badge={
        total > 0 && !unused ? (
          <span className="text-tertiary-foreground text-meta tabular-nums">
            {t("modeShare", { share: Math.round((days / total) * 100) })}
          </span>
        ) : null
      }
      actions={
        score === null ? null : (
          <span className="text-heading text-stat tabular-nums">
            {f.work(score)}
          </span>
        )
      }
    >
      {unused ? (
        <HomeEmpty>{t("modeUnused")}</HomeEmpty>
      ) : items.length === 0 ? (
        <HomeEmpty>{t("roleUnset")}</HomeEmpty>
      ) : (
        <div className="flex flex-col">
          {items.map((item) => (
            <ItemRow
              key={item.key}
              item={item}
              published={Boolean(month.publishedAt)}
            />
          ))}
        </div>
      )}
    </HomeCard>
  )
}

/** A whole year: each quarter's score, opening that quarter. */
function YearOverview({ kpi }: { kpi: MonthlyKpi }) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const pathname = usePathname()
  return (
    <HomeCard title={t("quarterOverview")}>
      <div className="flex flex-col">
        {kpi.quarters.map(({ quarter, score, provisional }) => {
          const done = kpi.months.filter(
            (m) => quarterOfMonth(m.month) === quarter && m.publishedAt,
          )
          return (
            <HomeRow
              key={quarter}
              href={`${pathname}?period=${quarter}`}
              title={quarterShort(quarter)}
              subtitle={[
                t("monthsCount", { n: done.length }),
                provisional && t("provisional"),
              ]
                .filter(Boolean)
                .join(" · ")}
              trailing={
                <>
                  <CategoryChip score={score} />
                  <span className="w-12 text-right">
                    {score === null ? <EmptyValue /> : f.final(score)}
                  </span>
                </>
              }
            />
          )
        })}
      </div>
    </HomeCard>
  )
}
