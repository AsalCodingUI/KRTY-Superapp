"use client"

import { useBreadcrumbTrail, type Crumb } from "@/components/page-breadcrumbs"
import { matchProjectPath } from "@/shared/config/project-sections"
import { useProjectSummary } from "@/shared/hooks/useProjectSummary"
import { useLeadSites } from "@/page-slices/leads/model/data"
import { globalItems, scopePages, workspaces } from "@/shared/config/workspaces"
import { PROJECT_SECTION_KEYS } from "@/components/nav-project"
import { useT } from "@/shared/i18n/client"
import { usePathname } from "next/navigation"
import { useCallback, useMemo } from "react"
import { TabStrip, useAppTabsSync } from "@/widgets/app-tabs/ui/AppTabs"
import { useAppTabs } from "@/widgets/app-tabs/model/tabs-store"
import { ShellControls } from "@/components/shell-controls"
import { useMacChrome } from "@/components/desktop-shell"
import { useSidebar } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"
import type { TabIcon } from "@/widgets/app-tabs/model/tabs-store"

// Every nav item any role can see (static config, built once).
let navItems: ReturnType<(typeof workspaces)[number]["items"]> | undefined
const allNavItems = () =>
  (navItems ??= [
    ...globalItems(),
    ...scopePages(),
    ...workspaces.flatMap((ws) => [
      ...ws.items({ role: "stakeholder", is_super_admin: true }),
      ...ws.items({ role: "employee" }),
    ]),
  ])

/** Current section, taken from the navigation config (fallback: path). */
function useSection(): Crumb {
  const pathname = usePathname()
  const t = useT("nav")
  const match = useMemo(
    () =>
      allNavItems()
        .filter(
          (item) =>
            pathname === item.href || pathname.startsWith(`${item.href}/`),
        )
        .sort((a, b) => b.href.length - a.href.length)[0],
    [pathname],
  )
  if (match) return { label: t(match.name), href: match.href }
  if (pathname.startsWith("/settings")) return { label: t("settings") }
  const seg = pathname.split("/").filter(Boolean)[0] ?? "dashboard"
  return {
    label: seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, " "),
    href: `/${seg}`,
  }
}

/** The nav item an href belongs to (longest match). */
function navItemFor(href: string) {
  const path = href.split("?")[0]
  return allNavItems()
    .filter((item) => path === item.href || path.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]
}

/**
 * The row above the page sheet, on the chrome, shown only when there's
 * something for it: two or more tabs (widgets/app-tabs), or the panel
 * folded (then it carries the toggle, ← → and +, which otherwise sit at
 * the top of the sidebar column: shell-controls.tsx). Otherwise the page
 * sheet runs the window's full height. Each tab is named after its page:
 * the last step (section, project trail, or what the page adds with
 * useBreadcrumbs). Phones have neither: their tab bar and the page title.
 * It always syncs the active tab's name and icon, shown or not.
 */
export function SiteHeader() {
  const t = useT("nav")
  const mac = useMacChrome()
  const { state } = useSidebar()
  const folded = state === "collapsed"
  const { tabs } = useAppTabs()
  const section = useSection()
  const pathname = usePathname()
  const projectPath = matchProjectPath(pathname)
  const { data: project } = useProjectSummary(projectPath?.ref)
  const extra = useBreadcrumbTrail()
  // A Leads site (/leads/<id>): its tab shows the site's tile, as its row.
  const leadId = /^\/leads\/([^/]+)/.exec(pathname)?.[1]
  const { data: leadSites } = useLeadSites(Boolean(leadId))
  const lead = leadId ? leadSites?.find((s) => s.id === leadId) : undefined

  const sectionLabel = projectPath
    ? PROJECT_SECTION_KEYS[projectPath.section.slug]
      ? t(PROJECT_SECTION_KEYS[projectPath.section.slug])
      : projectPath.section.name
    : null
  const last: Crumb | undefined = extra.at(-1)
  // A project page reads "Owlpine · Tugas" unless the page names itself.
  const title =
    last?.label ??
    (projectPath
      ? project?.name
        ? sectionLabel && projectPath.slug
          ? `${project.name} · ${sectionLabel}`
          : project.name
        : ""
      : section.label)
  const icon = useMemo<TabIcon | undefined>(
    () =>
      projectPath && project
        ? { kind: "project", id: project.id, name: project.name }
        : lead
          ? { kind: "project", id: lead.id, name: lead.name }
          : section.href
          ? { kind: "nav", href: section.href }
          : undefined,
    [projectPath, project, lead, section.href],
  )
  useAppTabsSync({ title, icon })
  const navIcon = useCallback(
    (href: string) => navItemFor(href)?.icon ?? null,
    [],
  )
  // A tab not visited yet is named after its section until it loads.
  const describe = useCallback(
    (href: string) => {
      const item = navItemFor(href)
      return item ? { title: t(item.name), href: item.href } : null
    },
    [t],
  )

  if (tabs.length < 2 && !folded) return null
  return (
    <header
      data-slot="app-tabs"
      className={cn(
        // On the sheet's white; the page scrolls below. 44px
        // (--app-tabs-height).
        "text-foreground relative z-30 flex h-11 min-w-0 shrink-0 items-center gap-3 px-2 max-md:hidden",
        // No hairline: a 24px fade of the sheet's white below it, the
        // page scrolling out under it (Linear's).
        "after:from-background dark:after:from-surface after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-6 after:bg-linear-to-b after:to-transparent",
        // Folded in the Mac app: the toggle where it sits open, 5.5rem
        // in, past the traffic lights (rail 52px + 36px).
        folded && mac && "pl-9",
      )}
    >
      {/* The whole row drags the window in the Mac app (the shell
          script's selector; its buttons and tabs still click): with the
          panel folded there's no other bare chrome to grab. */}
      <div
        data-slot="app-topbar"
        // Chrome, not text: the arrow cursor, nothing to select (as
        // ShellTopRow).
        className="flex h-full min-w-0 flex-1 cursor-default items-center gap-3 select-none"
      >
        {/* On the web the toggle stays on the rail (ShellTopRow). */}
        {folded && <ShellControls trigger={mac} />}
        {tabs.length > 1 && <TabStrip navIcon={navIcon} describe={describe} />}
      </div>
    </header>
  )
}
