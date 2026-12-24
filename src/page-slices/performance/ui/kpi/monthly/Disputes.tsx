"use client"

import {
  answerDispute,
  submitDispute,
  type Dispute,
} from "@/app/(main)/performance/actions/kpi-inputs-actions"
import { HomeCard } from "@/app/(main)/dashboard/components/home-card"
import { Badge, type BadgeVariant } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import type { MessageKey } from "@/shared/i18n/messages"
import { useT } from "@/shared/i18n/client"
import * as React from "react"
import { toast } from "sonner"
import { useKpiFormat } from "./format"

const STATUS: Record<
  Dispute["status"],
  { variant: BadgeVariant; label: MessageKey<"kpi"> }
> = {
  open: { variant: "warning", label: "disputeOpen" },
  accepted: { variant: "success", label: "disputeAccepted" },
  rejected: { variant: "destructive", label: "disputeRejected" },
}

/** The employee contests a published score, once per publication. */
export function DisputeButton({
  month,
  label,
  onSaved,
}: {
  month: string
  /** "Februari 2027" */
  label: string
  onSaved: () => Promise<unknown>
}) {
  const t = useT("kpi")
  const tc = useT("common")
  const [open, setOpen] = React.useState(false)
  const [evidence, setEvidence] = React.useState("")
  const [sending, setSending] = React.useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSending(true)
    const result = await submitDispute(month, evidence).catch(() => ({
      success: false,
      error: t("errSave"),
    }))
    if (!result.success) toast.error(result.error ?? t("errSave"))
    else {
      toast.success(t("disputeSent"))
      setOpen(false)
      await onSaved()
    }
    setSending(false)
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t("dispute")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("disputeTitle", { month: label })}</DialogTitle>
            <DialogDescription>{t("disputeDescription")}</DialogDescription>
          </DialogHeader>
          <form
            id="dispute-form"
            onSubmit={submit}
            className="gap-field flex flex-col"
          >
            <Label htmlFor="dispute-evidence">{t("disputeEvidence")}</Label>
            <Textarea
              id="dispute-evidence"
              required
              autoFocus
              maxLength={4000}
              className="max-h-60 min-h-24"
              placeholder={t("disputePlaceholder")}
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
            />
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              {tc("cancel")}
            </Button>
            <Button
              type="submit"
              form="dispute-form"
              disabled={sending || !evidence.trim()}
            >
              {sending && <Spinner data-icon="inline-start" />}
              {t("disputeSend")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Accept (the score goes back to a draft) or reject with a reason. */
function AnswerButton({
  dispute,
  name,
  onSaved,
}: {
  dispute: Dispute
  name: string
  onSaved: () => Promise<unknown>
}) {
  const t = useT("kpi")
  const [open, setOpen] = React.useState(false)
  const [answer, setAnswer] = React.useState("")
  const [sending, setSending] = React.useState<"accept" | "reject" | null>(null)

  const send = async (accept: boolean) => {
    setSending(accept ? "accept" : "reject")
    const result = await answerDispute(dispute.id, accept, answer).catch(
      () => ({ success: false, error: t("errSave") }),
    )
    if (!result.success) toast.error(result.error ?? t("errSave"))
    else {
      toast.success(t("disputeAnswered"))
      setOpen(false)
      await onSaved()
    }
    setSending(null)
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        {t("disputeReply")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("disputeReplyTitle", { name })}</DialogTitle>
            <DialogDescription>{t("disputeReplyHint")}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <p className="text-sm whitespace-pre-line">{dispute.evidence}</p>
            <div className="gap-field flex flex-col">
              <Label htmlFor="dispute-answer">{t("disputeAnswer")}</Label>
              <Textarea
                id="dispute-answer"
                maxLength={2000}
                className="max-h-40 min-h-16"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={sending !== null || !answer.trim()}
              onClick={() => send(false)}
            >
              {sending === "reject" && <Spinner data-icon="inline-start" />}
              {t("disputeReject")}
            </Button>
            <Button disabled={sending !== null} onClick={() => send(true)}>
              {sending === "accept" && <Spinner data-icon="inline-start" />}
              {t("disputeAccept")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** The month's contested scores with their answers; nothing without any. */
export function DisputesCard({
  disputes,
  staff,
  name,
  onSaved,
}: {
  disputes: Dispute[]
  /** Stakeholders answer them. */
  staff: boolean
  name: string
  onSaved: () => Promise<unknown>
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  if (disputes.length === 0) return null
  return (
    <HomeCard title={t("disputeCard")}>
      <ul className="divide-border flex flex-col divide-y">
        {disputes.map((d) => {
          const status = STATUS[d.status]
          return (
            <li
              key={d.id}
              className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={status.variant}>{t(status.label)}</Badge>
                <span className="text-muted-foreground text-meta">
                  {t("disputeOn", {
                    date: f.date(d.submitted_at),
                    score: f.final(d.contested_score),
                  })}
                </span>
              </div>
              <p className="text-sm break-words whitespace-pre-line">
                {d.evidence}
              </p>
              {d.answer && (
                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground text-meta">
                    {t("disputeAnswer")}
                  </span>
                  <p className="text-sm break-words whitespace-pre-line">
                    {d.answer}
                  </p>
                </div>
              )}
              {staff && d.status === "open" && (
                <div className="pt-1">
                  <AnswerButton dispute={d} name={name} onSaved={onSaved} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </HomeCard>
  )
}
