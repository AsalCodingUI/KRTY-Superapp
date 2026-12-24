"use client"

import type {
  Delay,
  WorkReview,
} from "@/app/(main)/performance/actions/kpi-inputs-actions"
import {
  saveMonthlyScores,
  type MonthItem,
  type MonthKpi,
  type MonthlyPerson,
} from "@/app/(main)/performance/actions/kpi-monthly-actions"
import { SectionTitle } from "@/components/section-title"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog"
import {
  averageScore,
  bonusesAreValid,
  isRubricKpi,
  KPI_MODES,
  KPI_ROLE_LABELS,
  monthResult,
  quarterOfMonth,
} from "@/entities/performance/lib/kpi-monthly"
import {
  scheduleCount,
  targetProgress,
  type InternalBrief,
} from "@/entities/performance/lib/kpi-internal"
import { todayJakarta } from "@/entities/performance/lib/kpi-phases"
import { useT } from "@/shared/i18n/client"
import * as React from "react"
import { toast } from "sonner"
import { BonusFields, type BonusEntry } from "./BonusFields"
import { CategoryChip } from "./CategoryChip"
import { useKpiFormat } from "./format"
import { useTargetText } from "./InternalWork"
import { ScorePicker } from "./ScorePicker"

/** Same cap as the table (migrations/kpi_monthly.sql). */
const MAX_NOTE = 2000

type Entry = { score: number | null; note: string }

/** The person's KPI board cards, and their days for briefs this quarter. */
type Internal = { briefs: InternalBrief[]; days: number }

/** What the app knows about a KPI this month: the rubric behind the quality
 *  KPI, delays not to count, the quarter's target and the schedule of the
 *  internal work. */
function useHint(
  kpi: MonthKpi,
  works: WorkReview[],
  delays: Delay[],
  internal: Internal,
) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const targetText = useTargetText()
  return (item: MonthItem) => {
    if (item.skipped) return t("hintNoBriefDays")
    const inMode = works.filter((w) => w.mode === item.mode)
    if (isRubricKpi(item)) {
      const done = inMode.filter((w) => w.average !== null)
      const mean = averageScore(done.map((w) => w.average))
      return mean === null
        ? t("hintRubricNone")
        : t("hintRubric", { score: f.rubric(mean), n: done.length })
    }
    if (item.key === "on_time" && delays.length > 0)
      return t("hintDelays", { n: delays.length })
    if (item.mode === "internal" && item.key === "output" && kpi.role) {
      if (internal.days === 0)
        return t(kpi.internalDays === 0 ? "noTarget" : "noTargetOther")
      const quarter = quarterOfMonth(kpi.month)
      return targetProgress(kpi.role, internal.days, internal.briefs, quarter)
        .map(targetText)
        .map((p) => [p.label, p.progress].join(" "))
        .join(", ")
    }
    if (item.mode === "internal" && item.key === "schedule") {
      const { onTime, total } = scheduleCount(
        internal.briefs,
        `${kpi.month}-01`,
        `${kpi.month}-31`,
        todayJakarta(),
      )
      return total === 0
        ? t("hintScheduleNone")
        : t("hintSchedule", { n: onTime, total })
    }
    return null
  }
}

/**
 * The scoring form for one person's month: 1–5 per KPI and for the
 * attitude and a bonus, next to the person's own scores and what the app
 * knows, with the final score worked out as it's filled in. Saves a
 * draft; publishing happens on the person's page. Give it a new `key` each
 * time it opens so it starts from the saved scores.
 */
export function MonthlyScoreSheet({
  open,
  onOpenChange,
  person,
  kpi,
  works,
  delays,
  internal,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  person: MonthlyPerson
  kpi: MonthKpi
  /** The month's own. */
  works: WorkReview[]
  delays: Delay[]
  internal: Internal
  onSaved: () => Promise<unknown>
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const id = (item: { mode: string; key: string }) => `${item.mode}.${item.key}`
  const [entries, setEntries] = React.useState<Record<string, Entry>>(() =>
    Object.fromEntries(
      kpi.items.map((i) => [id(i), { score: i.score, note: i.note ?? "" }]),
    ),
  )
  const [attitude, setAttitude] = React.useState(kpi.attitude)
  const [attitudeNote, setAttitudeNote] = React.useState(kpi.attitudeNote ?? "")
  const [bonuses, setBonuses] = React.useState<BonusEntry[]>(kpi.bonuses)
  const hintOf = useHint(kpi, works, delays, internal)
  const [dirty, setDirty] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [confirmClose, setConfirmClose] = React.useState(false)

  const change = (key: string, patch: Partial<Entry>) => {
    setDirty(true)
    setEntries((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))
  }

  const total = kpi.projectDays + kpi.internalDays
  const preview = monthResult({
    projectDays: kpi.projectDays,
    internalDays: kpi.internalDays,
    items: kpi.items.map((i) => ({ ...i, score: entries[id(i)].score })),
    attitude,
    bonus: bonuses.reduce((sum, b) => sum + b.points, 0),
  }).final

  const save = async () => {
    setSaving(true)
    const result = await saveMonthlyScores({
      userId: person.id,
      month: kpi.month,
      attitude,
      attitudeNote,
      scores: kpi.items.map((i) => ({
        mode: i.mode,
        key: i.key,
        ...entries[id(i)],
      })),
      bonuses,
    }).catch(() => ({ success: false, error: t("errSave") }))
    if (!result.success) toast.error(result.error ?? t("errSave"))
    else {
      setDirty(false)
      toast.success(t("saved"))
      await onSaved()
    }
    setSaving(false)
    return result.success
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (o) return
        if (dirty) setConfirmClose(true)
        else onOpenChange(false)
      }}
    >
      <SheetContent className="w-full gap-0 data-[side=right]:sm:max-w-2xl">
        <SheetHeader className="min-h-16 py-3">
          <div className="flex min-w-0 flex-col">
            <SheetTitle className="truncate">
              {t("formTitle", { month: f.month(kpi.month) })}
            </SheetTitle>
            <SheetDescription className="truncate">
              {[person.full_name, kpi.role && KPI_ROLE_LABELS[kpi.role]]
                .filter(Boolean)
                .join(" · ")}
            </SheetDescription>
          </div>
        </SheetHeader>

        <div className="scroll-pane pane-px-5 min-h-0 flex-1">
          <div className="flex flex-col gap-6 py-4">
            <p className="text-muted-foreground text-meta">{t("scaleHint")}</p>
            {KPI_MODES.map((mode) => {
              const days =
                mode === "project" ? kpi.projectDays : kpi.internalDays
              // Sure to have no days: every week is filled in.
              const unused = days === 0 && total > 0 && kpi.weeksMissing === 0
              return (
                <section key={mode} className="flex flex-col">
                  <SectionTitle
                    className="pt-0"
                    extra={
                      total > 0
                        ? t("modeShare", {
                            share: Math.round((days / total) * 100),
                          })
                        : t("modeDaysUnknown")
                    }
                  >
                    {t(mode === "project" ? "modeProject" : "modeInternal")}
                  </SectionTitle>
                  {unused ? (
                    <p className="text-muted-foreground text-meta">
                      {t("modeUnused")}
                    </p>
                  ) : (
                    kpi.items
                      .filter((i) => i.mode === mode)
                      .map((item) => {
                        const label = item.label ? t(item.label) : item.key
                        const entry = entries[id(item)]
                        const hint = hintOf(item)
                        return (
                          <div
                            key={item.key}
                            className="border-border/70 flex flex-col gap-2 border-b py-3 last:border-b-0"
                          >
                            <div className="flex items-center justify-between gap-4">
                              <div className="min-w-0">
                                <p className="text-sm">{label}</p>
                                <p className="text-muted-foreground text-meta">
                                  {[
                                    t("weight", { n: item.weight }),
                                    item.target && t(item.target),
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                                {hint && <p className="text-meta">{hint}</p>}
                                {(item.self !== null || item.selfNote) && (
                                  <p className="text-meta">
                                    {[
                                      item.self !== null &&
                                        t("selfScore", { n: item.self }),
                                      item.selfNote,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </p>
                                )}
                              </div>
                              {item.skipped ? (
                                <span className="text-tertiary-foreground text-meta whitespace-nowrap">
                                  {t("notAssessed")}
                                </span>
                              ) : (
                                <ScorePicker
                                  label={label}
                                  value={entry.score}
                                  onChange={(score) =>
                                    change(id(item), { score })
                                  }
                                />
                              )}
                            </div>
                            <Input
                              size="sm"
                              value={entry.note}
                              maxLength={MAX_NOTE}
                              aria-label={t("noteOf", { label })}
                              placeholder={t("notePlaceholder")}
                              onChange={(e) =>
                                change(id(item), { note: e.target.value })
                              }
                            />
                          </div>
                        )
                      })
                  )}
                </section>
              )
            })}

            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-foreground text-sm">{t("attitude")}</h2>
                  <p className="text-muted-foreground text-meta">
                    {t("attitudeTarget")}
                  </p>
                </div>
                <ScorePicker
                  label={t("attitude")}
                  value={attitude}
                  onChange={(v) => {
                    setDirty(true)
                    setAttitude(v)
                  }}
                />
              </div>
              <Textarea
                value={attitudeNote}
                maxLength={MAX_NOTE}
                aria-label={t("noteOf", { label: t("attitude") })}
                placeholder={t("attitudePlaceholder")}
                className="max-h-40 min-h-16"
                onChange={(e) => {
                  setDirty(true)
                  setAttitudeNote(e.target.value)
                }}
              />
            </section>
            <BonusFields
              value={bonuses}
              onChange={(next) => {
                setDirty(true)
                setBonuses(next)
              }}
            />
          </div>
        </div>

        <SheetFooter>
          <div
            className="mr-auto flex min-w-0 flex-wrap items-center gap-2"
            aria-live="polite"
          >
            <span className="text-muted-foreground text-meta">
              {t("preview")}
            </span>
            {preview === null ? (
              <span className="text-tertiary-foreground text-meta">
                {t("previewWaiting")}
              </span>
            ) : (
              <>
                <span className="text-heading text-stat tabular-nums">
                  {f.final(preview)}
                </span>
                <CategoryChip score={preview} />
              </>
            )}
          </div>
          <Button
            disabled={saving || !dirty || !bonusesAreValid(bonuses)}
            onClick={async () => {
              if (await save()) onOpenChange(false)
            }}
          >
            {saving && <Spinner data-icon="inline-start" />}
            {t(saving ? "saving" : "saveDraft")}
          </Button>
        </SheetFooter>

        <UnsavedChangesDialog
          open={confirmClose}
          onOpenChange={setConfirmClose}
          saving={saving}
          onDiscard={() => {
            setConfirmClose(false)
            onOpenChange(false)
          }}
          onSave={async () => {
            if (await save()) {
              setConfirmClose(false)
              onOpenChange(false)
            }
          }}
        />
      </SheetContent>
    </Sheet>
  )
}
