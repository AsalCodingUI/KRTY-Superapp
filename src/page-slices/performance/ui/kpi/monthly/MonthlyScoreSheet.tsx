"use client"

import {
  saveMonthlyScores,
  type MonthKpi,
  type MonthlyPerson,
} from "@/app/(main)/performance/actions/kpi-monthly-actions"
import { X } from "@/components/icons"
import { SectionTitle } from "@/components/section-title"
import { SegmentedControl } from "@/components/segmented-control"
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog"
import {
  KPI_MODES,
  KPI_ROLE_LABELS,
  monthResult,
} from "@/entities/performance/lib/kpi-monthly"
import { cn } from "@/lib/utils"
import { useT } from "@/shared/i18n/client"
import * as React from "react"
import { toast } from "sonner"
import { CategoryChip } from "./CategoryChip"
import { useKpiFormat } from "./format"

const SCALE = ["1", "2", "3", "4", "5"].map((n) => ({ value: n, label: n }))
/** Same cap as the table (migrations/kpi_monthly.sql). */
const MAX_NOTE = 2000

/** 1–5, or nothing (not assessed). */
function ScorePicker({
  label,
  value,
  onChange,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
}) {
  const t = useT("kpi")
  return (
    <div
      role="group"
      aria-label={t("scoreFor", { label })}
      className="flex shrink-0 items-center gap-1"
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t("clearOf", { label })}
              className={cn(
                "text-muted-foreground",
                value === null && "invisible",
              )}
              onClick={() => onChange(null)}
            />
          }
        >
          <X />
        </TooltipTrigger>
        <TooltipContent>{t("clear")}</TooltipContent>
      </Tooltip>
      <SegmentedControl
        fitContent
        items={SCALE}
        value={value === null ? "" : String(value)}
        onChange={(v) => onChange(Number(v))}
      />
    </div>
  )
}

type Entry = { score: number | null; note: string }

/**
 * The scoring form for one person's month: 1–5 per KPI and for the
 * attitude, with the final score worked out as it's filled in. Saves a
 * draft; publishing happens on the person's page. Give it a new `key` each
 * time it opens so it starts from the saved scores.
 */
export function MonthlyScoreSheet({
  open,
  onOpenChange,
  person,
  kpi,
  review360,
  quarter,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  person: MonthlyPerson
  kpi: MonthKpi
  review360: number | null
  /** "Q1 2027" */
  quarter: string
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
                              </div>
                              <ScorePicker
                                label={label}
                                value={entry.score}
                                onChange={(score) =>
                                  change(id(item), { score })
                                }
                              />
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
                    {t("attitudeTarget")}{" "}
                    {review360 === null
                      ? t("review360None", { quarter })
                      : t("review360", { quarter, n: Math.round(review360) })}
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
            disabled={saving || !dirty}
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
