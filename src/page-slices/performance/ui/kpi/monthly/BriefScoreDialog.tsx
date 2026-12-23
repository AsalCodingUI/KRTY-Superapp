"use client"

import { saveBriefScore } from "@/app/(main)/performance/actions/kpi-internal-actions"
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
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import type { RubricScores } from "@/entities/performance/lib/kpi-monthly"
import { useT } from "@/shared/i18n/client"
import * as React from "react"
import { toast } from "sonner"
import { RubricFields } from "./RubricFields"

/** The rubric on a KPI board card (stakeholders). Give it a new `key` each
 *  time it opens. */
export function BriefScoreDialog({
  open,
  onOpenChange,
  taskId,
  title,
  brief,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  taskId: string
  title: string
  brief: RubricScores & { note: string | null }
  onSaved: () => Promise<unknown>
}) {
  const t = useT("kpi")
  const tc = useT("common")
  const [scores, setScores] = React.useState<RubricScores>({
    c_brief: brief.c_brief,
    c_visual: brief.c_visual,
    c_consistent: brief.c_consistent,
    c_ready: brief.c_ready,
    c_explain: brief.c_explain,
  })
  const [note, setNote] = React.useState(brief.note ?? "")
  const [saving, setSaving] = React.useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    const result = await saveBriefScore(taskId, scores, note).catch(() => ({
      success: false,
      error: t("errSave"),
    }))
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
          <DialogTitle>{t("scoreBriefTitle", { title })}</DialogTitle>
          <DialogDescription>{t("scoreBriefIntro")}</DialogDescription>
        </DialogHeader>
        <form
          id="brief-score-form"
          onSubmit={submit}
          className="flex flex-col gap-4"
        >
          <RubricFields scores={scores} onChange={setScores} />
          <div className="gap-field flex flex-col">
            <Label htmlFor="brief-note">
              {t("note")}{" "}
              <span className="text-muted-foreground font-normal">
                ({tc("optional")})
              </span>
            </Label>
            <Textarea
              id="brief-note"
              maxLength={2000}
              className="max-h-40 min-h-16"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </form>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {tc("cancel")}
          </Button>
          <Button type="submit" form="brief-score-form" disabled={saving}>
            {saving && <Spinner data-icon="inline-start" />}
            {tc(saving ? "saving" : "save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
