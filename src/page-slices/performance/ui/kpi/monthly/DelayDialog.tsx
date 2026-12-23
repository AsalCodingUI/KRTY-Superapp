"use client"

import {
  deleteDelay,
  saveDelay,
  type Delay,
  type WorkLog,
} from "@/app/(main)/performance/actions/kpi-inputs-actions"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { DateField } from "@/components/date-field"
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
import { MONTHLY_KPI_START } from "@/entities/performance/lib/kpi-monthly"
import { todayJakarta } from "@/entities/performance/lib/kpi-phases"
import { useT } from "@/shared/i18n/client"
import * as React from "react"
import { toast } from "sonner"
import { WorkFields } from "./WorkFields"

/** Logs a deadline missed because of the client. Give it a new `key` each
 *  time it opens. */
export function DelayDialog({
  open,
  onOpenChange,
  delay,
  log,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Null for a new one. */
  delay: Delay | null
  log: WorkLog
  onSaved: () => Promise<unknown>
}) {
  const t = useT("kpi")
  const tc = useT("common")
  const today = todayJakarta()
  const [form, setForm] = React.useState({
    userId: delay?.user_id ?? "",
    title: delay?.title ?? "",
    projectId: delay?.project_id ?? null,
    reason: delay?.reason ?? "",
    day: delay?.due_on ?? today,
  })
  const [days, setDays] = React.useState(delay ? String(delay.days) : "")
  const [saving, setSaving] = React.useState(false)
  const [asking, setAsking] = React.useState(false)
  const change = (patch: Partial<typeof form>) =>
    setForm((prev) => ({ ...prev, ...patch }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    const result = await saveDelay({
      id: delay?.id ?? null,
      ...form,
      days: Number(days),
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
          <DialogTitle>{t(delay ? "editDelay" : "addDelay")}</DialogTitle>
          <DialogDescription>{t("delaysIntro")}</DialogDescription>
        </DialogHeader>
        <form id="delay-form" onSubmit={submit} className="flex flex-col gap-4">
          <WorkFields
            people={log.people.filter((p) => !p.own)}
            projects={log.projects}
            {...form}
            onChange={change}
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="gap-field flex min-w-0 flex-col">
              <Label htmlFor="delay-day">{t("dueOn")}</Label>
              <DateField
                id="delay-day"
                required
                min={`${MONTHLY_KPI_START}-01`}
                max={today}
                value={form.day}
                onChange={(day) => change({ day })}
              />
            </div>
            <div className="gap-field flex min-w-0 flex-col">
              <Label htmlFor="delay-days">{t("delayDays")}</Label>
              <Input
                id="delay-days"
                required
                inputMode="numeric"
                maxLength={3}
                value={days}
                onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))}
              />
            </div>
          </div>
          <div className="gap-field flex flex-col">
            <Label htmlFor="delay-reason">{t("delayReason")}</Label>
            <Textarea
              id="delay-reason"
              required
              maxLength={2000}
              className="max-h-40 min-h-16"
              placeholder={t("delayReasonPlaceholder")}
              value={form.reason}
              onChange={(e) => change({ reason: e.target.value })}
            />
          </div>
        </form>
        <DialogFooter>
          {delay && (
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
            form="delay-form"
            disabled={
              saving ||
              !form.title.trim() ||
              !form.userId ||
              !form.day ||
              !form.reason.trim() ||
              !Number(days)
            }
          >
            {saving && <Spinner data-icon="inline-start" />}
            {tc(saving ? "saving" : "save")}
          </Button>
        </DialogFooter>
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={t("deleteDelayTitle", { title: delay?.title ?? "" })}
          confirmText={tc("delete")}
          variant="destructive"
          onConfirm={async () => {
            if (!delay) return
            const result = await deleteDelay(delay.id)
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
