"use client"

import {
  deleteWorkReview,
  saveWorkReview,
  type WorkLog,
  type WorkReview,
} from "@/app/(main)/performance/actions/kpi-inputs-actions"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { DateField } from "@/components/date-field"
import { SegmentedControl } from "@/components/segmented-control"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { dialogWidth } from "@/components/ui/dialog-sections"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import {
  MONTHLY_KPI_START,
  PM_CRITERION,
  RUBRIC_CRITERIA,
  rubricAverage,
  type KpiMode,
  type RubricScores,
} from "@/entities/performance/lib/kpi-monthly"
import { todayJakarta } from "@/entities/performance/lib/kpi-phases"
import { useT } from "@/shared/i18n/client"
import * as React from "react"
import { toast } from "sonner"
import { useKpiFormat } from "./format"
import { RubricChip } from "./RubricChip"
import { ScorePicker } from "./ScorePicker"
import { WorkFields } from "./WorkFields"

/**
 * Reviews one work on the rubric's five criteria. Give it a new `key` each
 * time it opens. A PM only scores the handover; the rest shows as it is.
 */
export function WorkReviewDialog({
  open,
  onOpenChange,
  review,
  log,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Null for a new one. */
  review: WorkReview | null
  log: WorkLog
  onSaved: () => Promise<unknown>
}) {
  const t = useT("kpi")
  const tc = useT("common")
  const f = useKpiFormat()
  const today = todayJakarta()
  const [form, setForm] = React.useState({
    userId: review?.user_id ?? "",
    title: review?.title ?? "",
    mode: (review?.mode ?? "project") as KpiMode,
    projectId: review?.project_id ?? null,
    link: review?.link ?? "",
    day: review?.reviewed_on ?? today,
    note: review?.note ?? "",
  })
  const [scores, setScores] = React.useState<RubricScores>(() => ({
    c_brief: review?.c_brief ?? null,
    c_visual: review?.c_visual ?? null,
    c_consistent: review?.c_consistent ?? null,
    c_ready: review?.c_ready ?? null,
    c_explain: review?.c_explain ?? null,
  }))
  const [saving, setSaving] = React.useState(false)
  const [asking, setAsking] = React.useState(false)
  const change = (patch: Partial<typeof form>) =>
    setForm((prev) => ({ ...prev, ...patch }))

  const average = rubricAverage(scores)
  const done = RUBRIC_CRITERIA.filter((c) => scores[c.key] !== null).length
  // An existing review's details are the stakeholder's to change.
  const locked = !log.scoresAll && review !== null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    const result = await saveWorkReview({
      id: review?.id ?? null,
      ...form,
      scores,
    }).catch(() => ({ success: false, error: t("errSave") }))
    if (!result.success) toast.error(result.error ?? t("errSave"))
    else {
      toast.success(tc("saved"))
      await onSaved()
      onOpenChange(false)
    }
    setSaving(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={dialogWidth.form}>
        <DialogHeader>
          <DialogTitle>{t(review ? "editReview" : "addReview")}</DialogTitle>
          <DialogDescription>
            {t(log.scoresAll ? "rubricIntro" : "handoverOnly")}
          </DialogDescription>
        </DialogHeader>
        <form
          id="work-review-form"
          onSubmit={submit}
          className="flex flex-col gap-4"
        >
          <WorkFields
            people={log.people.filter((p) => p.rubric && !p.own)}
            projects={log.projects}
            {...form}
            withProject={form.mode === "project"}
            disabled={locked}
            onChange={change}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
            <div className="gap-field flex min-w-0 flex-col">
              <Label>{t("workMode")}</Label>
              <SegmentedControl
                value={form.mode}
                disabled={locked}
                onChange={(mode) =>
                  change({
                    mode,
                    ...(mode === "internal" && { projectId: null }),
                  })
                }
                items={[
                  { value: "project", label: t("totalProject") },
                  { value: "internal", label: t("totalInternal") },
                ]}
              />
            </div>
            <div className="gap-field flex min-w-0 flex-col">
              <Label htmlFor="work-day">{t("reviewedOn")}</Label>
              <DateField
                id="work-day"
                required
                disabled={locked}
                min={`${MONTHLY_KPI_START}-01`}
                max={today}
                value={form.day}
                onChange={(day) => change({ day })}
              />
            </div>
          </div>
          <div className="gap-field flex flex-col">
            <Label htmlFor="work-link">
              {t("link")}{" "}
              <span className="text-muted-foreground font-normal">
                ({tc("optional")})
              </span>
            </Label>
            <Input
              id="work-link"
              type="url"
              disabled={locked}
              maxLength={1000}
              placeholder={t("linkPlaceholder")}
              value={form.link}
              onChange={(e) => change({ link: e.target.value })}
            />
          </div>
          <div className="flex flex-col">
            {RUBRIC_CRITERIA.map((c) => (
              <div
                key={c.key}
                className="border-border/70 flex items-center justify-between gap-4 border-b py-3 last:border-b-0"
              >
                <div className="min-w-0">
                  <p className="text-sm">
                    {t(c.label)}{" "}
                    <span className="text-tertiary-foreground text-meta whitespace-nowrap">
                      {t("weight", { n: c.weight })}
                    </span>
                  </p>
                  <p className="text-muted-foreground text-meta">{t(c.hint)}</p>
                </div>
                <ScorePicker
                  label={t(c.label)}
                  value={scores[c.key]}
                  disabled={!log.scoresAll && c.key !== PM_CRITERION}
                  onChange={(v) =>
                    setScores((prev) => ({ ...prev, [c.key]: v }))
                  }
                />
              </div>
            ))}
            <div
              className="flex min-h-8 items-center gap-2 pt-2"
              aria-live="polite"
            >
              <span className="text-muted-foreground text-meta">
                {t("rubricScore")}
              </span>
              {average === null ? (
                <span className="text-tertiary-foreground text-meta">
                  {t("criteriaDone", { n: done })}
                </span>
              ) : (
                <>
                  <span className="text-heading text-stat tabular-nums">
                    {f.rubric(average)}
                  </span>
                  <RubricChip average={average} />
                </>
              )}
            </div>
          </div>
          <div className="gap-field flex flex-col">
            <Label htmlFor="work-note">
              {t("note")}{" "}
              <span className="text-muted-foreground font-normal">
                ({tc("optional")})
              </span>
            </Label>
            <Textarea
              id="work-note"
              disabled={locked}
              maxLength={2000}
              className="max-h-40 min-h-16"
              value={form.note}
              onChange={(e) => change({ note: e.target.value })}
            />
          </div>
        </form>
        <DialogFooter>
          {review && log.scoresAll && (
            <Button
              type="button"
              variant="destructive-ghost"
              className="sm:mr-auto"
              onClick={() => setAsking(true)}
            >
              {tc("delete")}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {tc("cancel")}
          </Button>
          <Button
            type="submit"
            form="work-review-form"
            disabled={saving || !form.title.trim() || !form.userId || !form.day}
          >
            {saving && <Spinner data-icon="inline-start" />}
            {tc(saving ? "saving" : "save")}
          </Button>
        </DialogFooter>
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={t("deleteReviewTitle", { title: review?.title ?? "" })}
          confirmText={tc("delete")}
          variant="destructive"
          onConfirm={async () => {
            if (!review) return
            const result = await deleteWorkReview(review.id)
            if (!result.success)
              return void toast.error(result.error ?? t("errSave"))
            toast.success(t("deleted"))
            await onSaved()
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
