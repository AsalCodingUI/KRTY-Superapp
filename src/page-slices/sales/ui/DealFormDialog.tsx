"use client"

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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { cleanAmount } from "@/page-slices/finance/ui/SubscriptionDialog"
import { useT } from "@/shared/i18n/client"
import { useState } from "react"
import { toast } from "sonner"
import {
  DEAL_SOURCES,
  DEAL_STAGES,
  SOURCE_LABEL,
  STAGE_LABEL,
  type Deal,
  type DealSource,
  type DealStage,
  type useDealWriter,
} from "../model/data"
import { StageDot } from "./StageDot"

type Writer = ReturnType<typeof useDealWriter>

/** Add or edit a deal; editing also deletes. */
export function DealFormDialog({
  deal,
  open,
  onOpenChange,
  writer,
}: {
  deal: Deal | null
  open: boolean
  onOpenChange: (open: boolean) => void
  writer: Writer
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open && (
          <DealForm
            deal={deal}
            writer={writer}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function DealForm({
  deal,
  writer,
  onDone,
}: {
  deal: Deal | null
  writer: Writer
  onDone: () => void
}) {
  const t = useT("sales")
  const tc = useT("common")
  const [form, setForm] = useState({
    title: deal?.title ?? "",
    company: deal?.company ?? "",
    source: deal?.source ?? ("dribbble" as DealSource),
    stage: deal?.stage ?? ("prospect" as DealStage),
    value: deal?.value != null ? String(deal.value) : "",
    currency: deal?.currency ?? "USD",
    url: deal?.url ?? "",
    next_step_at: deal?.next_step_at ?? "",
    notes: deal?.notes ?? "",
  })
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))
  const orNull = (v: string) => v.trim() || null

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    writer.save.mutate(
      {
        id: deal?.id,
        input: {
          title: form.title.trim(),
          company: orNull(form.company),
          contact_name: deal?.contact_name ?? null,
          source: form.source,
          stage: form.stage,
          value: form.value ? Number(form.value) : null,
          currency: form.currency,
          url: orNull(form.url),
          next_step_at: form.next_step_at || null,
          notes: orNull(form.notes),
        },
      },
      {
        onSuccess: () => {
          toast.success(deal ? t("dealUpdated") : t("dealCreated"))
          onDone()
        },
        onError: () => toast.error(t("errSave")),
      },
    )
  }

  const text = (
    key: "title" | "company" | "url",
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) => (
    <div className="gap-field flex flex-col">
      <Label htmlFor={`deal-${key}`}>{label}</Label>
      <Input
        id={`deal-${key}`}
        value={form[key]}
        onChange={(e) => set(key, e.target.value)}
        {...props}
      />
    </div>
  )

  return (
    <>
      <DialogHeader>
        <DialogTitle>{deal ? t("editDeal") : t("newDeal")}</DialogTitle>
        <DialogDescription>{t("dealFormDesc")}</DialogDescription>
      </DialogHeader>
      <form id="deal-form" onSubmit={submit} className="flex flex-col gap-4">
        {text("title", t("fieldTitle"), {
          required: true,
          autoFocus: !deal,
          maxLength: 160,
          placeholder: t("fieldTitlePlaceholder"),
        })}
        {/* Klien | nilai, tahap | sumber, link | follow-up. No contact
            (marketplaces don't give one) and no currency: deals are in USD
            (an older one keeps its own). */}
        <div className="grid grid-cols-2 gap-3">
          {text("company", t("fieldCompany"), { maxLength: 120 })}
          <div className="gap-field flex flex-col">
            <Label htmlFor="deal-value">
              {t("fieldValue")}{" "}
              <span className="text-muted-foreground font-normal">
                ({form.currency})
              </span>
            </Label>
            <Input
              id="deal-value"
              inputMode="decimal"
              className="tabular-nums"
              placeholder="0"
              value={form.value}
              onChange={(e) =>
                set("value", cleanAmount(e.target.value, form.currency))
              }
            />
          </div>
          <div className="gap-field flex flex-col">
            <Label>{t("fieldStage")}</Label>
            <Select
              value={form.stage}
              onValueChange={(v) => v && set("stage", v as DealStage)}
            >
              <SelectTrigger className="w-full" aria-label={t("fieldStage")}>
                <SelectValue>
                  {(v: DealStage) => (
                    <span className="flex items-center gap-2">
                      <StageDot stage={v} />
                      {t(STAGE_LABEL[v])}
                    </span>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {DEAL_STAGES.map((s) => (
                  <SelectItem key={s} value={s}>
                    <StageDot stage={s} />
                    {t(STAGE_LABEL[s])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="gap-field flex flex-col">
            <Label>{t("fieldSource")}</Label>
            <Select
              value={form.source}
              onValueChange={(v) => v && set("source", v as DealSource)}
            >
              <SelectTrigger className="w-full" aria-label={t("fieldSource")}>
                <SelectValue>
                  {(v: DealSource) => t(SOURCE_LABEL[v])}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {DEAL_SOURCES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(SOURCE_LABEL[s])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {text("url", t("fieldUrl"), {
            maxLength: 500,
            placeholder: "https://…",
          })}
          <div className="gap-field flex flex-col">
            <Label htmlFor="deal-next">{t("fieldNextStep")}</Label>
            <DateField
              id="deal-next"
              value={form.next_step_at}
              onChange={(v) => set("next_step_at", v)}
            />
          </div>
        </div>
        <div className="gap-field flex flex-col">
          <Label htmlFor="deal-notes">
            {t("fieldNotes")}{" "}
            <span className="text-muted-foreground font-normal">
              ({tc("optional")})
            </span>
          </Label>
          <Textarea
            id="deal-notes"
            rows={3}
            maxLength={4000}
            value={form.notes}
            onChange={(e) => set("notes", e.target.value)}
          />
        </div>
      </form>
      <DialogFooter>
        {deal && (
          <Button
            type="button"
            variant="destructive-ghost"
            className="mr-auto"
            onClick={() => setConfirmDelete(true)}
          >
            {t("dealDelete")}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onDone}>
          {tc("cancel")}
        </Button>
        <Button
          type="submit"
          form="deal-form"
          disabled={writer.save.isPending || !form.title.trim()}
        >
          {writer.save.isPending && <Spinner data-icon="inline-start" />}
          {writer.save.isPending ? tc("saving") : tc("save")}
        </Button>
      </DialogFooter>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("dealDeleteTitle", { name: deal?.title ?? "" })}
        description={t("dealDeleteDesc")}
        confirmText={tc("delete")}
        cancelText={tc("cancel")}
        variant="destructive"
        onConfirm={() => {
          if (!deal) return
          writer.remove.mutate(deal.id, {
            onSuccess: () => toast.success(t("dealDeleted")),
          })
          onDone()
        }}
      />
    </>
  )
}
