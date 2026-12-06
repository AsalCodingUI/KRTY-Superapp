"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/utils"

const SlotContext = React.createContext<HTMLElement | null>(null)
/** Inside a TabActionsRow (its slot may not be mounted yet). */
const InRowContext = React.createContext(false)

/**
 * A page's tabs row with room on its right for the open tab's actions
 * (Kunci periode, Tambah slot, + Kompetensi): the tab renders them with
 * `TabActions`, and they sit level with the tabs instead of beside its
 * stats or above its list.
 */
export function TabActionsRow({
  tabs,
  children,
  className,
}: {
  /** The TabNavigation. */
  tabs: React.ReactNode
  /** The tab's content (anything inside can use TabActions). */
  children: React.ReactNode
  className?: string
}) {
  const [slot, setSlot] = React.useState<HTMLElement | null>(null)
  return (
    <SlotContext.Provider value={slot}>
      <div className={cn("flex min-w-0 items-center gap-3", className)}>
        <div className="min-w-0 flex-1">{tabs}</div>
        <div
          ref={setSlot}
          data-slot="tab-actions"
          className="flex shrink-0 items-center gap-2 empty:hidden"
        />
      </div>
      <InRowContext.Provider value>{children}</InRowContext.Provider>
    </SlotContext.Provider>
  )
}

/** Whether a TabActionsRow is above (its actions slot is mounted). */
export function useTabActionsSlot() {
  return React.useContext(SlotContext)
}

/**
 * The open tab's actions, shown on the right of its tabs row
 * (TabActionsRow). Outside one, they render in place.
 */
export function TabActions({ children }: { children: React.ReactNode }) {
  const slot = useTabActionsSlot()
  const inRow = React.useContext(InRowContext)
  if (slot) return createPortal(children, slot)
  // A row above that hasn't mounted its slot yet: nothing for a frame.
  if (inRow) return null
  return <>{children}</>
}

