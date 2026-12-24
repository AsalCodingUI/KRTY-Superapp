"use client"

import { X } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { MAX_BONUS } from "@/entities/performance/lib/kpi-monthly"
import { useT } from "@/shared/i18n/client"
import { RiAddLine } from "@/shared/ui/lucide-icons"

export type BonusEntry = { points: number; reason: string }

/** The month's extra points: whole points, each with its reason. */
export function BonusFields({
  value,
  onChange,
}: {
  value: BonusEntry[]
  onChange: (value: BonusEntry[]) => void
}) {
  const t = useT("kpi")
  const total = value.reduce((sum, b) => sum + b.points, 0)
  const change = (index: number, patch: Partial<BonusEntry>) =>
    onChange(value.map((b, i) => (i === index ? { ...b, ...patch } : b)))
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-foreground text-sm">{t("bonus")}</h2>
          <p className="text-muted-foreground text-meta">{t("bonusHint")}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={total >= MAX_BONUS}
          onClick={() => onChange([...value, { points: 1, reason: "" }])}
        >
          <RiAddLine data-icon="inline-start" />
          {t("bonusAdd")}
        </Button>
      </div>
      {value.map((b, i) => (
        <div key={i} className="flex items-center gap-2">
          <Select
            value={String(b.points)}
            onValueChange={(v) => v && change(i, { points: Number(v) })}
          >
            <SelectTrigger
              size="sm"
              className="w-18 shrink-0 tabular-nums"
              aria-label={t("bonusPointsLabel", { n: i + 1 })}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: MAX_BONUS }, (_, n) => (
                <SelectItem key={n} value={String(n + 1)}>
                  {t("bonusPoints", { n: n + 1 })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            size="sm"
            maxLength={300}
            value={b.reason}
            aria-label={t("bonusReason", { n: i + 1 })}
            placeholder={t("bonusReasonPlaceholder")}
            onChange={(e) => change(i, { reason: e.target.value })}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="text-muted-foreground shrink-0"
            aria-label={t("bonusRemove", { n: i + 1 })}
            onClick={() => onChange(value.filter((_, x) => x !== i))}
          >
            <X />
          </Button>
        </div>
      ))}
      {total > MAX_BONUS && (
        <FieldError>{t("bonusOver", { n: total })}</FieldError>
      )}
    </section>
  )
}
