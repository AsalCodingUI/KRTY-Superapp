"use client"

import { X } from "@/components/icons"
import { SegmentedControl } from "@/components/segmented-control"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { useT } from "@/shared/i18n/client"

const SCALE = ["1", "2", "3", "4", "5"].map((n) => ({ value: n, label: n }))

/** 1–5, or nothing (not assessed). */
export function ScorePicker({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  disabled?: boolean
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
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t("clearOf", { label })}
              className={cn(
                "text-muted-foreground",
                (value === null || disabled) && "invisible",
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
        disabled={disabled}
        items={SCALE}
        value={value === null ? "" : String(value)}
        onChange={(v) => onChange(Number(v))}
      />
    </div>
  )
}
