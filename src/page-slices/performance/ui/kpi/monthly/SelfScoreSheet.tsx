"use client"

import { saveSelfScores } from "@/app/(main)/performance/actions/kpi-inputs-actions"
import type { MonthKpi } from "@/app/(main)/performance/actions/kpi-monthly-actions"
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
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog"
import {
  KPI_MODES,
  KPI_ROLE_LABELS,
} from "@/entities/performance/lib/kpi-monthly"
import { useT } from "@/shared/i18n/client"
import * as React from "react"
import { toast } from "sonner"
import { useKpiFormat } from "./format"
import { ScorePicker } from "./ScorePicker"

/**
 * The employee's own 1–5 per KPI, for the monthly 1:1. Shown next to the
 * official scores, never counted. Give it a new `key` each time it opens.
 */
export function SelfScoreSheet({
  open,
  onOpenChange,
  kpi,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  kpi: MonthKpi
  onSaved: () => Promise<unknown>
}) {
  const t = useT("kpi")
  const tc = useT("common")
  const f = useKpiFormat()
  const id = (item: { mode: string; key: string }) => `${item.mode}.${item.key}`
  const [entries, setEntries] = React.useState(() =>
    Object.fromEntries(
      kpi.items.map((i) => [id(i), { score: i.self, note: i.selfNote ?? "" }]),
    ),
  )
  const [dirty, setDirty] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [confirmClose, setConfirmClose] = React.useState(false)
  const change = (
    key: string,
    patch: Partial<{ score: number | null; note: string }>,
  ) => {
    setDirty(true)
    setEntries((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))
  }

  const total = kpi.projectDays + kpi.internalDays
  // A mode that surely has no days this month isn't scored.
  const modes = KPI_MODES.filter((mode) => {
    const days = mode === "project" ? kpi.projectDays : kpi.internalDays
    return days > 0 || total === 0 || kpi.weeksMissing > 0
  })

  const save = async () => {
    setSaving(true)
    const result = await saveSelfScores(
      kpi.month,
      kpi.items.map((i) => ({ mode: i.mode, key: i.key, ...entries[id(i)] })),
    ).catch(() => ({ success: false, error: t("errSave") }))
    if (!result.success) toast.error(result.error ?? t("errSave"))
    else {
      setDirty(false)
      toast.success(t("selfSaved"))
      await onSaved()
      setConfirmClose(false)
      onOpenChange(false)
    }
    setSaving(false)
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
              {t("selfTitle", { month: f.month(kpi.month) })}
            </SheetTitle>
            <SheetDescription className="truncate">
              {kpi.role && KPI_ROLE_LABELS[kpi.role]}
            </SheetDescription>
          </div>
        </SheetHeader>
        <div className="scroll-pane pane-px-5 min-h-0 flex-1">
          <div className="flex flex-col gap-6 py-4">
            <p className="text-muted-foreground text-meta">{t("selfHint")}</p>
            {modes.map((mode) => (
              <section key={mode} className="flex flex-col">
                <SectionTitle className="pt-0">
                  {t(mode === "project" ? "modeProject" : "modeInternal")}
                </SectionTitle>
                {kpi.items
                  .filter((i) => i.mode === mode && !i.skipped)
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
                            {item.target && (
                              <p className="text-muted-foreground text-meta">
                                {t(item.target)}
                              </p>
                            )}
                          </div>
                          <ScorePicker
                            label={label}
                            value={entry.score}
                            onChange={(score) => change(id(item), { score })}
                          />
                        </div>
                        <Input
                          size="sm"
                          value={entry.note}
                          maxLength={2000}
                          aria-label={t("noteOf", { label })}
                          placeholder={t("notePlaceholder")}
                          onChange={(e) =>
                            change(id(item), { note: e.target.value })
                          }
                        />
                      </div>
                    )
                  })}
              </section>
            ))}
          </div>
        </div>
        <SheetFooter>
          <Button disabled={saving || !dirty} onClick={save}>
            {saving && <Spinner data-icon="inline-start" />}
            {tc(saving ? "saving" : "save")}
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
          onSave={save}
        />
      </SheetContent>
    </Sheet>
  )
}
