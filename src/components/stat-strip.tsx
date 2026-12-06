import { orEmpty as emptyMark } from "@/components/empty-value"
import { RollingValue } from "@/components/rolling-value"
import { TabActions } from "@/components/tab-actions"
import { cn } from "@/lib/utils"

export type StatStripItem = {
  /** Defaults to the item's index. */
  key?: string
  label: React.ReactNode
  value: React.ReactNode
}

/**
 * Headline numbers under a page's title or tabs (Tim, Cuti & Kehadiran):
 * one outlined card split into cells, label over value. From lg the cells
 * share one row with a hairline between them; below, a 2–3 column grid.
 */
export function StatStrip({
  items,
  aside,
  orEmpty = false,
  className,
}: {
  items: StatStripItem[]
  /** Controls, e.g. locking the period or the main action: on the tabs
   *  row's right (TabActionsRow), else beside the card. */
  aside?: React.ReactNode
  /** A missing value (null, "", a dash) shows the dashed empty mark. */
  orEmpty?: boolean
  className?: string
}) {
  return (
    <div
      data-slot="stat-strip"
      // 16px around it; right under a PageHeader its pb-4 already is the
      // 16px, so no top margin there (else 32px).
      className={cn(
        "my-4 flex items-center gap-3 [[data-slot=page-header]+&]:mt-0",
        className,
      )}
    >
      <dl className="stat-strip min-w-0 flex-1">
        {items.map((item, i) => (
          <div key={item.key ?? i} className="stat-tile">
            <dt className="text-muted-foreground truncate text-sm">
              {item.label}
            </dt>
            {/* A dd, so a Skeleton can stand in for the value. */}
            <dd className="text-heading text-stat truncate font-normal tabular-nums">
              {orEmpty ? (
                <RollingValue
                  value={
                    typeof item.value === "number" ||
                    typeof item.value === "string"
                      ? item.value
                      : null
                  }
                >
                  {emptyMark(item.value)}
                </RollingValue>
              ) : typeof item.value === "string" ||
                typeof item.value === "number" ? (
                <RollingValue>{item.value}</RollingValue>
              ) : (
                item.value
              )}
            </dd>
          </div>
        ))}
      </dl>
      {/* Level with the tabs when there's a tabs row (TabActionsRow),
          else on the card's right. */}
      {aside && (
        <TabActions>
          <div className="flex items-center gap-2">{aside}</div>
        </TabActions>
      )}
    </div>
  )
}
