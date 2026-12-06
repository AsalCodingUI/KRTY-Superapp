"use client"

import { cn } from "@/lib/utils"
import { DURATION, EASE_OUT_CSS, webkitStill } from "@/shared/lib/motion"
import * as React from "react"

/**
 * The settle every switched view plays: a 4px rise and fade, 200ms,
 * strong ease-out. Web Animations, no fill: nothing is left behind (a
 * leftover transform would trap fixed and sticky children). Off under
 * reduced motion and while WebKit motion is off (WEBKIT_STILL).
 */
export function playSettle(el: HTMLElement | null | undefined) {
  if (
    !el?.animate ||
    webkitStill() ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return
  el.animate(
    [
      { opacity: 0, transform: "translateY(4px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: DURATION.base * 1000, easing: EASE_OUT_CSS },
  )
}

/** A ref that settles its element in whenever `value` changes (not on
 *  the first render). */
export function useSwitchEnter<T extends HTMLElement = HTMLDivElement>(
  value: unknown,
) {
  const ref = React.useRef<T>(null)
  const last = React.useRef(value)
  React.useEffect(() => {
    if (Object.is(last.current, value)) return
    last.current = value
    playSettle(ref.current)
  }, [value])
  return ref
}

/**
 * Content switched by a tab row, segmented control or view toggle (table ↔
 * list, Bulan ↔ Minggu): it settles in when `value` changes, never on
 * load. Nothing remounts; pass the same `value` the control drives.
 */
export function SwitchEnter({
  value,
  className,
  children,
  ...props
}: {
  value: unknown
} & React.ComponentProps<"div">) {
  const ref = useSwitchEnter(value)
  return (
    <div ref={ref} className={cn(className)} {...props}>
      {children}
    </div>
  )
}
