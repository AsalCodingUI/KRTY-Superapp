"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { siteConfig } from "@/app/siteConfig"
import { AppIcon } from "@/components/app-icon"
import { AppearancePopover } from "@/components/appearance-popover"
import { AccountMenu, WorkspaceTabs } from "@/components/app-topbar"
import { GlobalSearch } from "@/widgets/global-search/ui/GlobalSearch"
import { Notifications } from "@/widgets/notifications/ui/Notifications"

import { NavMain } from "@/components/nav-main"
import { NewMenu } from "@/components/new-menu"
import { useProjectTree } from "@/components/nav-project"
import { leadHref, useLeadTree } from "@/page-slices/leads/ui/lead-tree"
import { useLeadSites } from "@/page-slices/leads/model/data"
import { WikiNewButton } from "@/page-slices/wiki/ui/WikiNewButton"
import { useWikiTree } from "@/page-slices/wiki/ui/wiki-tree"
import { WikiTreeNav } from "@/page-slices/wiki/ui/WikiTreeNav"
import { PrefetchLink } from "@/components/prefetch-link"
import { SidebarNotices } from "@/components/sidebar-notices"
import { useWorkspaceNav } from "@/components/workspace-nav"
import { useWhatsNewUnseen } from "@/page-slices/whats-new/model/unseen"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { Collapse } from "@/components/ui/collapse"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarCompact,
  SidebarRail,
  useSidebar,
  SidebarHeader,
} from "@/components/ui/sidebar"
import {
  globalItems,
  itemMatch,
  matchesRoute,
  resolveActiveChild,
  type WorkspaceItem,
  type WorkspaceProfile,
} from "@/shared/config/workspaces"
import { accessLevel, canOpenPage } from "@/shared/config/access"
import { useUserProfile } from "@/shared/hooks/useUserProfile"
import { useT } from "@/shared/i18n/client"
import { ChevronDown, Settings, Sparkles } from "@/components/icons"
import { usePathname, useRouter } from "next/navigation"
import { replaceUrl } from "@/shared/lib/url-params"

/** A 32px icon button in the sidebar's bottom row, named on hover. */
function BottomIcon({
  label,
  active,
  dot,
  render,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  dot?: boolean
  render?: React.ReactElement
  onClick?: () => void
  children: React.ReactNode
}) {
  // Its own tooltip: the menu button's shows only when collapsed, and
  // these are icons only either way.
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <SidebarMenuButton
            aria-label={label}
            isActive={active}
            render={render}
            onClick={onClick}
            // Square, the icon centred.
            className="not-data-active:blend-ink relative size-8! shrink-0 justify-center p-0!"
          />
        }
      >
        {children}
        {dot && (
          <span
            aria-hidden
            className="bg-primary absolute top-1 right-1 size-1.5 rounded-full"
          />
        )}
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * Folded sections, for this visit only: every load starts with them open
 * (the projects are what you came for), and a fold lasts until reload.
 */
function useClosedSections() {
  const [closed, setState] = React.useState<string[]>([])
  const toggle = (id: string) =>
    setState((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  return [closed, toggle] as const
}

/** A group's muted label in the panel, where row labels start. */
function PanelLabel({ children }: { children: React.ReactNode }) {
  return (
    <SidebarGroupLabel className="text-muted-foreground blend-ink mx-3 mb-0.5 pl-3 font-normal">
      {children}
    </SidebarGroupLabel>
  )
}

/**
 * A titled list that folds, Obvious-style ("⌃ Recent"): a muted label with
 * the chevron before it; the label is the toggle. Always open while the
 * sidebar is collapsed to icons.
 */
function NavSection({
  label,
  open,
  onToggle,
  children,
}: {
  label: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    // mt-1: 16px from the list above (the content's 12px gap + 4), the
    // same 16px as between every block of the sidebar.
    <div className="mt-1 flex flex-col">
      <SidebarGroupLabel
        render={<button type="button" />}
        aria-expanded={open}
        onClick={onToggle}
        // The chevron on the icon column, the label where row labels start.
        // mb-0.5: 2px to the first item, the rows' step. Full width, so
        // the whole row folds it, not just the words.
        className="blend-ink text-muted-foreground hover:text-foreground mx-3 mb-0.5 cursor-pointer justify-start gap-2 pl-3 text-left font-normal transition-colors"
      >
        <ChevronDown
          className={cn("size-3! transition-transform duration-200 ease-out motion-reduce:transition-none", open && "rotate-180")}
        />
        {label}
      </SidebarGroupLabel>
      <Collapse open={open}>{children}</Collapse>
    </div>
  )
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname()
  const { profile } = useUserProfile()
  const { loading, active, badges } = useWorkspaceNav()
  const { isMobile, open, setOpen } = useSidebar()
  // A workspace without a panel (Password): the panel folds while it's
  // shown and comes back when another one is.
  const folded = React.useRef(false)
  const direct = Boolean(active?.direct)
  React.useEffect(() => {
    if (isMobile) return
    if (direct && open) {
      folded.current = true
      setOpen(false)
    } else if (!direct && folded.current) {
      folded.current = false
      if (!open) setOpen(true)
    }
    // Only when the workspace changes (a hand toggle on it stays).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direct, isMobile])
  const [closed, toggleSection] = useClosedSections()
  const t = useT("nav")
  const tPrefs = useT("prefs")
  // A dot on Yang baru while there's something the viewer hasn't seen.
  const { count: whatsNewUnseen } = useWhatsNewUnseen()

  // Active projects, each opening in place to its pages.
  const projectTree = useProjectTree()
  // Leads' sites (its panel), loaded only while Leads is open.
  const leadsOpen = active?.id === "leads"
  const leadTree = useLeadTree(leadsOpen)
  // The wiki's pages (its panel), loaded only while the wiki is open.
  const wikiOpen = active?.id === "wiki"
  const wikiTree = useWikiTree(wikiOpen)
  // Leads, the wiki and Password are panels of their own: no + Baru,
  // search or the always-there pages (the wiki has its own + Halaman baru).
  const ownPanel = leadsOpen || wikiOpen || active?.id === "vault"

  // The top block, for whoever can open each page.
  const topItems = React.useMemo(() => {
    if (!profile) return []
    const level = accessLevel(profile as WorkspaceProfile)
    return globalItems().filter((item) => canOpenPage(item.href, level))
  }, [profile])

  // The best-matching row across the top block and the workspace's list is
  // the active page (so /calendar/santuy lights Kalender, /leave Cuti).
  const activeHref = React.useMemo(() => {
    let best: { href: string; length: number } | null = null
    for (const item of [...topItems, ...(active?.items ?? [])]) {
      const length = itemMatch(pathname, item)
      if (length && (!best || length > best.length))
        best = { href: item.href, length }
    }
    // Inside a project its row wins (not Semua project's /projects).
    for (const project of projectTree)
      if (
        matchesRoute(pathname, project.url) &&
        (!best || project.url.length > best.length)
      )
        best = { href: project.url, length: project.url.length }
    // A Leads site's row too (not Kelola situs' /leads), and a wiki page's.
    for (const site of [...leadTree, ...wikiTree])
      if (
        matchesRoute(pathname, site.url) &&
        (!best || site.url.length > best.length)
      )
        best = { href: site.url, length: site.url.length }
    return best?.href
  }, [active, topItems, projectTree, leadTree, wikiTree, pathname])

  const toNav = React.useCallback(
    (item: WorkspaceItem) => {
      const children = (item.children ?? []).filter(
        (c) => !c.can || c.can(profile as WorkspaceProfile),
      )
      const activeChild =
        item.href === activeHref
          ? resolveActiveChild(pathname, children)
          : undefined
      return {
        title: t(item.name),
        url: item.href,
        icon: <item.icon />,
        isActive: item.href === activeHref,
        badge: badges[item.href],
        items: children.map((c) => ({
          title: t(c.name),
          url: c.href,
          isActive: c.href === activeChild,
          badge: badges[c.href],
        })),
      }
    },
    [activeHref, badges, pathname, profile, t],
  )
  const navItems = React.useMemo(
    () => active?.items.map(toNav) ?? [],
    [active, toNav],
  )
  const topNav = React.useMemo(() => topItems.map(toNav), [topItems, toNav])

  // The pages that are always there (Beranda, Kalender, Tugas saya;
  // search is the title row's magnifier). The group's own padding off:
  // the column sets the edge.
  const topBlock = (
    <div className="[&>[data-sidebar=group]]:py-0">
      <NavMain items={topNav} />
    </div>
  )
  // The open workspace's pages; in Project, then the active projects,
  // each opening in place to its pages (no separate project menu).
  const workspaceList = loading ? (
    <SidebarGroup className="pt-0">
      <SidebarMenu>
        {Array.from({ length: 5 }).map((_, i) => (
          <SidebarMenuItem key={i}>
            <SidebarMenuSkeleton showIcon />
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  ) : leadsOpen ? (
    // Leads: its sites straight away (no fold), then Kelola situs.
    <>
      <div className="[&>[data-sidebar=group]]:py-0">
        <NavMain items={leadTree} />
      </div>
      <div className="[&>[data-sidebar=group]]:py-0">
        <NavMain items={navItems} />
      </div>
    </>
  ) : wikiOpen ? (
    // Wiki: Home, then the pages (every level opens), one list.
    <div className="[&>[data-sidebar=group]]:py-0">
      <WikiTreeNav />
    </div>
  ) : (
    <>
      {/* Its pages under a muted label (workspace-style groups). */}
      <div className="flex flex-col">
        <PanelLabel>{t("sectionManage")}</PanelLabel>
        <div className="[&>[data-sidebar=group]]:py-0">
          <NavMain items={navItems} />
        </div>
      </div>
      {active?.id === "project" && projectTree.length > 0 && (
        <NavSection
          label={t("activeProjects")}
          open={!closed.includes("projects")}
          onToggle={() => toggleSection("projects")}
        >
          <div className="[&>[data-sidebar=group]]:py-0">
            <NavMain items={projectTree} />
          </div>
        </NavSection>
      )}
    </>
  )
  // The account, then the theme, Yang baru (a dot while there's something
  // unseen) and Settings as icons: one row (Mixpanel-style), stacked on
  // the rail.
  const footer = (
    <SidebarGroup className="pt-0 pb-2">
      <div className="flex items-center gap-0.5 group-data-[collapsible=icon]:flex-col">
        <div className="min-w-0 flex-1 group-data-[collapsible=icon]:flex-none">
          <AccountMenu row side="top" />
        </div>
        {/* Theme and the chrome's color: on the rail from md up. */}
        {isMobile && <AppearancePopover className="size-8" />}
        <BottomIcon
          label={t("whatsNew")}
          active={matchesRoute(pathname, siteConfig.baseLinks.whatsNew)}
          dot={whatsNewUnseen > 0}
          render={<PrefetchLink href={siteConfig.baseLinks.whatsNew} />}
        >
          <Sparkles />
        </BottomIcon>
        <BottomIcon
          label={tPrefs("title")}
          onClick={() => {
            // Settings opens over the current page (?settings=…).
            const url = new URL(window.location.href)
            url.searchParams.set("settings", "general")
            replaceUrl(`${url.pathname}${url.search}`)
          }}
        >
          <Settings />
        </BottomIcon>
      </div>
    </SidebarGroup>
  )

  // The panel's title row: the open workspace (14px medium), its
  // actions as icons on the right (+ new, the bell, search ⌘K). On
  // phones the studio's mark and name, there's no rail there.
  const titleRow = (
    <div className="mb-2 flex h-8 min-w-0 items-center gap-0.5">
      {isMobile ? (
        <PrefetchLink
          href={siteConfig.baseLinks.dashboard}
          // pl-1.5: the avatar centres on the icon column below.
          className="flex min-w-0 flex-1 items-center gap-2 pl-1.5"
        >
          <AppIcon
            variant="badge"
            size={96}
            className="rounded-tile size-5 shrink-0"
          />
          <span className="text-foreground truncate text-sm font-medium">
            Kretya&apos;s Workspace
          </span>
        </PrefetchLink>
      ) : (
        // pl-2.5: where the rows' icons start.
        <span className="text-foreground blend-ink min-w-0 flex-1 truncate pl-2.5 text-sm font-medium">
          {active ? t(active.name) : null}
        </span>
      )}
      {!ownPanel && (
        <>
          <NewMenu variant="icon" />
          <Notifications variant="icon" />
          <GlobalSearch variant="icon" />
        </>
      )}
    </div>
  )
  // The panel (and the phone sheet): the title row, + Baru, the top
  // pages, the open workspace's pages, the cards, the footer.
  const panel = (
    <>
      <SidebarHeader
        // px-3: the same 12px edge as the menu rows below. In the sheet,
        // pt-3: 12px from its top edge.
        className={cn(
          // A panel of its own (its title alone): its rows start right
          // under it; the wiki's + Halaman baru gets the usual room.
          "gap-1 px-3",
          ownPanel && !wikiOpen ? "pb-1" : "pb-4",
          isMobile ? "pt-1.5" : "pt-3",
        )}
      >
        {titleRow}
        {/* Leads, the wiki and Password are their own: no + Baru,
            search or top pages (the wiki: its + Halaman baru). */}
        {!ownPanel && (
          <div className="-mx-3">{topBlock}</div>
        )}
        {wikiOpen && <WikiNewButton />}
        {/* Phones: Kantor | Project as tabs (the rail is md up). */}
        {isMobile && <WorkspaceTabs className="mt-3" />}
      </SidebarHeader>
      {/* The ends fade while there's more to scroll (scroll-fade). */}
      <SidebarContent className="scroll-fade gap-3">
        {workspaceList}
      </SidebarContent>
      {/* Cards above the footer: app update, what's new, the Mac app. */}
      <SidebarNotices />
      {/* From md up the account, Yang baru and Settings are on the rail. */}
      {isMobile && footer}
    </>
  )

  if (isMobile)
    return (
      <Sidebar
        collapsible="icon"
        className="on-chrome overflow-hidden"
        data-chrome-dark=""
        {...props}
      >
        {panel}
      </Sidebar>
    )

  // From md up the panel sits inside the page sheet (Obvious-style), the
  // page beside it; the rail (AppRail) stays on the chrome. Collapsing
  // folds the panel away.
  return (
    <Sidebar inline className="on-chrome" data-chrome-dark="" {...props}>
      <SidebarRail />
      {panel}
    </Sidebar>
  )
}

/**
 * The slim column on the chrome, md up (Obvious-style): the studio's mark,
 * the workspaces (Kantor, Project), the theme at the bottom. Everything
 * else is in the panel inside the sheet.
 */
export function AppRail() {
  return (
    <SidebarCompact
      data-chrome-dark=""
      className={cn(
        "on-chrome hidden w-(--sidebar-width-icon) shrink-0 flex-col pb-1.5 md:flex",
        // The first circle centred on the panel's title row (56–88px).
        "pt-2.5",
      )}
    >
      {/* The workspaces (the toggle is in the column's top row,
          shell-controls.tsx). */}
      <WorkspaceRail />
      <div className="flex-1" />
      <RailFooter />
    </SidebarCompact>
  )
}

/** A 36px icon on the rail, as the workspaces': secondary ink, a faint
 *  fill on hover and while its page is open. */
function RailIcon({
  label,
  active,
  dot,
  render,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  dot?: boolean
  render?: React.ReactElement
  onClick?: () => void
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <SidebarMenuButton
            aria-label={label}
            isActive={active}
            render={render}
            onClick={onClick}
            className="not-data-active:text-chrome-muted not-data-active:[&_svg]:blend-ink data-active:bg-chrome-selected data-active:text-foreground hover:bg-chrome-hover relative size-9! shrink-0 justify-center rounded-[8px] p-0! group-data-[collapsible=icon]:size-9! group-data-[collapsible=icon]:p-0! [&_svg]:size-4"
          />
        }
      >
        {children}
        {dot && (
          <span
            aria-hidden
            className="bg-primary absolute top-1 right-1 size-1.5 rounded-full"
          />
        )}
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * The rail's bottom (md up; phones keep them in the sheet's footer):
 * Yang baru (a dot while there's something unseen), Settings, the theme
 * and the chrome's color, then the account (Codex's rail).
 */
function RailFooter() {
  const pathname = usePathname()
  const t = useT("nav")
  const tPrefs = useT("prefs")
  const { count: whatsNewUnseen } = useWhatsNewUnseen()
  return (
    // A plain column (its buttons aren't list items).
    <div className="flex flex-col items-center gap-1">
      <RailIcon
        label={t("whatsNew")}
        active={matchesRoute(pathname, siteConfig.baseLinks.whatsNew)}
        dot={whatsNewUnseen > 0}
        render={<PrefetchLink href={siteConfig.baseLinks.whatsNew} />}
      >
        <Sparkles />
      </RailIcon>
      <RailIcon
        label={tPrefs("title")}
        onClick={() => {
          // Settings opens over the current page (?settings=…).
          const url = new URL(window.location.href)
          url.searchParams.set("settings", "general")
          replaceUrl(`${url.pathname}${url.search}`)
        }}
      >
        <Settings />
      </RailIcon>
      <AppearancePopover className="blend-ink size-9 rounded-[8px]" />
      <div className="mt-1">
        <AccountMenu icon side="right" />
      </div>
    </div>
  )
}

/**
 * The workspaces, alone on the rail: picking one shows its pages in the
 * panel (a folded panel stays folded); the one shown is filled. A dot when one has something new.
 */
function WorkspaceRail() {
  const { loading, visible, active, select, hasBadge, lastPathOf } =
    useWorkspaceNav()
  const { open, setOpen } = useSidebar()
  const router = useRouter()
  const pathname = usePathname()
  // Leads opens on its first site (Gmail) the first time.
  const { data: leadSites } = useLeadSites(
    visible.some((w) => w.id === "leads"),
  )
  /** Where a workspace opens: its last page, else its home. */
  const targetOf = (ws: (typeof visible)[number]) =>
    lastPathOf(ws.id) ??
    (ws.id === "leads" && leadSites?.[0]
      ? leadHref(leadSites[0].id)
      : (ws.home ?? ws.items[0]?.href))
  const t = useT("nav")
  return (
    // ChatGPT's rail (measured): 36px buttons, 8px either side on the
    // 52px rail, 44px apart; 16px icons.
    <SidebarGroup className="py-0 group-data-[collapsible=icon]:px-2">
      <SidebarMenu className="gap-2">
        {!loading &&
          visible.length > 1 &&
          visible.map((ws) => {
            // A panel-less one (Password) is shown while its page is.
            // Folded or not: the panel's state doesn't change which
            // one is shown.
            const shown = ws.id === active?.id
            return (
              <SidebarMenuItem key={ws.id}>
                <SidebarMenuButton
                  tooltip={t(ws.name)}
                  isActive={shown}
                  aria-pressed={shown}
                  // Square (a fixed 8px corner: the theme's radius can be a
                  // pill). As ChatGPT's rail: the rest the secondary ink of
                  // the bar's toggle (55%), the shown one the chrome's selected
                  // fill and its solid icon (activeIcon). 16px icons.
                  className="not-data-active:text-chrome-muted not-data-active:[&_svg]:blend-ink data-active:bg-chrome-selected data-active:text-foreground relative rounded-[8px] group-data-[collapsible=icon]:size-9! group-data-[collapsible=icon]:p-2.5! [&_svg]:size-4"
                  // The one shown folds or opens the panel; another shows
                  // its pages, the panel left as it is.
                  onClick={() => {
                    if (ws.direct) {
                      const href = ws.items[0]?.href
                      if (href && !shown) router.push(href)
                      return
                    }
                    // The shown one toggles the panel; another keeps it as
                    // it is (folded stays folded until the toggle).
                    if (shown) return setOpen(!open)
                    select(ws.id)
                    // The page follows: where it was left, or its home.
                    const href = ws.id === active?.id ? null : targetOf(ws)
                    if (href && href !== pathname) router.push(href)
                  }}
                >
                  {shown && ws.activeIcon ? <ws.activeIcon /> : <ws.icon />}
                  <span>{t(ws.name)}</span>
                  {!shown && hasBadge(ws) && (
                    <span
                      aria-hidden
                      className="bg-primary absolute top-1 right-1 size-1.5 rounded-full"
                    />
                  )}
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          })}
      </SidebarMenu>
    </SidebarGroup>
  )
}
