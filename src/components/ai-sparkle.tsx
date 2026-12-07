"use client"

import { SPARKLE_D, STROKE, VIEWBOX } from "@/components/icons/custom"
import { useId } from "react"

/** Our sparkle, its outline in a violet-to-blue gradient: marks what the
 *  AI wrote (the 360 review's summary, Mikel's job notes). */
export function AiSparkle() {
  const id = useId()
  return (
    <svg viewBox={VIEWBOX} aria-hidden className="size-4" fill="none">
      <defs>
        <linearGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          x1="2"
          y1="2"
          x2="22"
          y2="22"
        >
          <stop offset="0" stopColor="var(--purple-9)" />
          <stop offset="1" stopColor="var(--blue-9)" />
        </linearGradient>
      </defs>
      <path
        d={SPARKLE_D}
        stroke={`url(#${id})`}
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
