import { cn } from "@/lib/utils"
import type { DealStage } from "../model/data"

/** Each stage's dot: grey → blue → amber → green, red for lost. */
export const STAGE_DOT: Record<DealStage, string> = {
  prospect: "bg-tertiary-foreground",
  contacted: "bg-info",
  replied: "bg-warning",
  won: "bg-success",
  lost: "bg-destructive",
}

export function StageDot({ stage }: { stage: DealStage }) {
  return (
    <span
      aria-hidden
      className={cn("size-2 shrink-0 rounded-full", STAGE_DOT[stage])}
    />
  )
}
