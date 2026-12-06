"use client"

import { useWorkspaceNav } from "@/components/workspace-nav"
import { matchProjectPath } from "@/shared/config/project-sections"
import { m } from "motion/react"
import { DURATION, EASE_OUT, EASE_OUT_CSS, webkitStill } from "@/shared/lib/motion"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

/** Left → right: Kantor, Project, then inside a project. */
const RANK: Record<string, number> = { personal: 0, project: 1 }
const rankOf = (key: string) =>
  key.startsWith("project:") ? 2 : (RANK[key.slice(3)] ?? 0)

/**
 * The page slides in with a soft blur when you move between workspaces or
 * into / out of a project, the same way as the sidebar's menu: forward
 * (Kantor → Project → a project) from the right, back from the left. While
 * the next page loads, the current one dims and blurs so the click shows
 * at once. Between pages of one workspace the new page settles in instead
 * (a 4px rise and fade, 200ms), without remounting anything.
 */
export function WorkspaceTransition({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const { routeId } = useWorkspaceNav()
  const project = matchProjectPath(pathname)
  const key = project ? `project:${project.ref}` : `ws:${routeId}`

  // Direction of the last move; 0 until the first one (no intro on load).
  const [moved, setMoved] = useState({ key, dir: 0 })
  if (moved.key !== key)
    setMoved({ key, dir: rankOf(key) >= rankOf(moved.key) ? 1 : -1 })
  const dir = moved.dir

  // A page change inside the workspace: the content settles in. Web
  // Animations on an inner box, no fill, so nothing is left behind (a
  // leftover transform would trap fixed and sticky children).
  const settle = useRef<HTMLDivElement>(null)
  const last = useRef({ key, pathname })
  useEffect(() => {
    const prev = last.current
    last.current = { key, pathname }
    if (prev.key !== key || prev.pathname === pathname) return
    const el = settle.current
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
  }, [key, pathname])

  return (
    <m.div
      key={key}
      initial={
        dir === 0 ? false : { opacity: 0, x: 28 * dir, filter: "blur(8px)" }
      }
      animate={{
        opacity: 1,
        x: 0,
        filter: "blur(0px)",
        // No filter / transform left behind: they would trap fixed and
        // sticky children.
        transitionEnd: { filter: "none" },
      }}
      transition={{ duration: DURATION.slow, ease: EASE_OUT }}
      className="flex flex-1 flex-col gap-4"
    >
      <div ref={settle} className="flex flex-1 flex-col gap-4">
        {children}
      </div>
    </m.div>
  )
}
