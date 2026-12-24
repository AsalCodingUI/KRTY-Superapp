"use client"

import {
  RUBRIC_CRITERIA,
  rubricAverage,
  type RubricCriterion,
  type RubricScores,
} from "@/entities/performance/lib/kpi-monthly"
import { useT } from "@/shared/i18n/client"
import { useKpiFormat } from "./format"
import { RubricChip } from "./RubricChip"
import { ScorePicker } from "./ScorePicker"

/** The rubric's five criteria with the average they make. */
export function RubricFields({
  scores,
  onChange,
  locked,
}: {
  scores: RubricScores
  onChange: (scores: RubricScores) => void
  /** Criteria the viewer only sees. */
  locked?: (key: RubricCriterion) => boolean
}) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const average = rubricAverage(scores)
  const done = RUBRIC_CRITERIA.filter((c) => scores[c.key] !== null).length
  return (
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
            disabled={locked?.(c.key)}
            onChange={(v) => onChange({ ...scores, [c.key]: v })}
          />
        </div>
      ))}
      <div className="flex min-h-8 items-center gap-2 pt-2" aria-live="polite">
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
  )
}
