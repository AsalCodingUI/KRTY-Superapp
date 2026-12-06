"use client"

import { useMacChrome } from "@/components/desktop-shell"
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"
import { useDarkChrome } from "@/shared/lib/display-prefs"
import { DARK_CHROME_KEY } from "@/shared/lib/display-prefs-script"
import { useEffect } from "react"
import { useAppTabs } from "@/widgets/app-tabs/model/tabs-store"
import {
  TabHistoryButtons,
  TabNewButton,
} from "@/widgets/app-tabs/ui/AppTabs"

/** The sidebar toggle, ← → and + (new tab): one row of 28px ghost
 *  buttons on the chrome. While the tabs show, + is after the last tab
 *  instead (TabStrip). `spread`: the toggle at the left, ← → + at the
 *  right (the open sidebar's top row); otherwise one group. */
const TRIGGER =
  "text-chrome-muted [&_svg]:blend-ink hover:bg-chrome-hover hover:text-foreground"

export function ShellControls({
  className,
  spread,
  trigger = true,
}: {
  className?: string
  spread?: boolean
  /** false: ← → + only (the web, folded: the toggle stays on the rail). */
  trigger?: boolean
}) {
  const { tabs } = useAppTabs()
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      {trigger && <SidebarTrigger className={TRIGGER} />}
      <div className={cn("flex items-center gap-1.5", spread && "ml-auto")}>
        <TabHistoryButtons />
        {tabs.length < 2 && <TabNewButton />}
      </div>
    </div>
  )
}

/**
 * The top of the sidebar column, md up (44px, the traffic lights' row in
 * the Mac app): the controls while the panel is open. Folded, the column
 * is the rail alone and the controls move to the row above the page
 * (site-header.tsx). Drags the window in the Mac app (data-slot).
 */
export function ShellTopRow() {
  const mac = useMacChrome()
  const { state } = useSidebar()
  const open = state === "expanded"
  // The dark sidebar (Tampilan) only while the panel is open (md up):
  // folded, the chrome takes the page's white, as in the light one
  // (globals.css; DISPLAY_SCRIPT does the same before first paint). The
  // setting is read from storage here, not the hook's value: that is
  // false while hydrating and would flash the light chrome.
  const [darkChrome] = useDarkChrome()
  useEffect(() => {
    const on = localStorage.getItem(DARK_CHROME_KEY) === "1"
    const wide = matchMedia("(min-width: 768px)").matches
    document.documentElement.toggleAttribute(
      "data-dark-chrome",
      on && (open || !wide),
    )
  }, [open, darkChrome])
  return (
    <div
      data-slot="app-topbar"
      data-chrome-dark=""
      className={cn(
        "on-chrome text-foreground flex h-11 shrink-0 cursor-default items-center select-none",
        // Mac: past the traffic lights. Web: the toggle on the rail's
        // icon column below, open or folded (12px + 28px fits the 52px
        // rail). Folded in the Mac app it's empty and keeps no padding:
        // the toggle moves past the traffic lights (site-header.tsx).
        open ? (mac ? "pr-3 pl-[5.5rem]" : "px-3") : !mac && "pl-3",
      )}
    >
      {open && <ShellControls spread className="flex-1" />}
      {!open && !mac && <SidebarTrigger className={TRIGGER} />}
    </div>
  )
}
