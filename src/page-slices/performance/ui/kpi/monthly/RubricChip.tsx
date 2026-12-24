"use client"

import { Badge, type BadgeVariant } from "@/components/ui/badge"
import { RUBRIC_PASS } from "@/entities/performance/lib/kpi-monthly"
import type { MessageKey } from "@/shared/i18n/messages"
import { useT } from "@/shared/i18n/client"

/** What a work's rubric average means: may it ship? */
export function RubricChip({ average }: { average: number | null }) {
  const t = useT("kpi")
  const [variant, label]: [BadgeVariant, MessageKey<"kpi">] =
    average === null
      ? ["secondary", "rubricWaiting"]
      : average >= RUBRIC_PASS
        ? ["success", "rubricPass"]
        : ["warning", "rubricRevise"]
  return <Badge variant={variant}>{t(label)}</Badge>
}
