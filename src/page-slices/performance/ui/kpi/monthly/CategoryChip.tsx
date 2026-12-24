"use client"

import { Badge } from "@/components/ui/badge"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { categoryFor } from "@/entities/performance/lib/kpi-monthly"
import { useT } from "@/shared/i18n/client"

/** The monthly score's category; nothing when there's no score yet. The
 *  tones are Badge variants. */
export function CategoryChip({ score }: { score: number | null }) {
  const t = useT("kpi")
  const category = categoryFor(score)
  if (!category) return null
  return (
    <Badge variant={category.tone} className="max-w-full">
      <span className="truncate">{t(category.label)}</span>
    </Badge>
  )
}

/** Marks the months that don't count towards bonuses yet. */
/** A quarter whose months aren't all published yet. */
export function ProvisionalBadge() {
  const t = useT("kpi")
  return (
    <Tooltip>
      <TooltipTrigger render={<Badge variant="secondary" tabIndex={0} />}>
        {t("provisional")}
      </TooltipTrigger>
      <TooltipContent className="max-w-60">
        {t("provisionalHint")}
      </TooltipContent>
    </Tooltip>
  )
}

export function TrialBadge() {
  const t = useT("kpi")
  return (
    <Tooltip>
      <TooltipTrigger render={<Badge variant="secondary" tabIndex={0} />}>
        {t("trial")}
      </TooltipTrigger>
      <TooltipContent className="max-w-60">{t("trialHint")}</TooltipContent>
    </Tooltip>
  )
}
