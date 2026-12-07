"use client"

import { useCallback, useEffect, useState } from "react"

/**
 * A long list drawn as it comes into view: the first `step` items, then
 * `step` more each time the marker after them (the returned ref, on an
 * empty element after the items) comes within `rootMargin` of the screen.
 * The rest isn't rendered until then (a column of 60 cards was 1,100
 * elements, six of them on screen). Without IntersectionObserver every
 * item shows.
 */
export function useRevealCount(total: number, step = 20, rootMargin = "600px") {
  const [count, setCount] = useState(step)
  const [marker, setMarker] = useState<Element | null>(null)
  const more = count < total
  useEffect(() => {
    if (!more || !marker) return
    if (typeof IntersectionObserver === "undefined") {
      setCount(total)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setCount((n) => n + step)
      },
      { rootMargin },
    )
    observer.observe(marker)
    return () => observer.disconnect()
    // Watched again after each step: a marker still near the screen then
    // reports again (an observer only reports changes).
  }, [more, marker, total, step, rootMargin, count])
  const ref = useCallback((el: Element | null) => setMarker(el), [])
  return { count: Math.min(count, total), more, ref }
}
