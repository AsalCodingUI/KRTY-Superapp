import { cn } from "@/lib/utils"
import * as React from "react"

/**
 * Animated show/hide for content under a toggle (list groups, nested nav).
 * Grid rows 0fr <-> 1fr give a height transition without measuring, and a
 * transition (not keyframes) so rapid toggles reverse from where they are.
 * Closed content stays mounted but inert, so it can't be tabbed into.
 * `lazy`: content closed from the start isn't rendered until it's first
 * opened (long lists of groups, most of them closed: the page stays light).
 */
export function Collapse({
  open,
  lazy = false,
  className,
  children,
}: {
  open: boolean
  lazy?: boolean
  className?: string
  children: React.ReactNode
}) {
  // Opened once: stays rendered, so closing it still animates.
  const [seen, setSeen] = React.useState(open)
  if (open && !seen) setSeen(true)
  return (
    <div
      data-state={open ? "open" : "closed"}
      inert={!open}
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-[opacity]",
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
      )}
    >
      <div className={cn("min-h-0 overflow-hidden", className)}>
        {lazy && !seen ? null : children}
      </div>
    </div>
  )
}
