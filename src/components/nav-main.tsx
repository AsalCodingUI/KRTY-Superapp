"use client"

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"
import { Collapse } from "@/components/ui/collapse"
import { SlidingIndicator } from "@/components/sliding-indicator"
import { cn } from "@/lib/utils"
import { ChevronRight } from "@/components/icons"
import { PrefetchLink } from "@/components/prefetch-link"
import { useT } from "@/shared/i18n/client"
import { ContextTarget } from "@/shared/context-menu"
import type { CtxContext, CtxItems } from "@/shared/context-menu/types"

type TargetItems = (ctx: CtxContext) => CtxItems | null | undefined
import { usePathname } from "next/navigation"
import { Fragment, memo, useEffect, useRef, useState } from "react"

/**
 * Count of things waiting on this page; hidden when zero. It pops when the
 * count goes up while you're here (not on first load), so new work is seen.
 */
export function NavBadge({ count }: { count?: number }) {
  const previous = useRef(count)
  const [pops, setPops] = useState(0)
  useEffect(() => {
    if (
      (count ?? 0) > (previous.current ?? 0) &&
      previous.current !== undefined
    )
      setPops((n) => n + 1)
    previous.current = count
  }, [count])

  if (!count) return null
  return (
    <span
      key={pops}
      className={cn(
        "bg-accent text-muted-foreground blend-ink ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-medium tabular-nums group-data-[collapsible=icon]:hidden",
        pops > 0 && "animate-count-pop motion-reduce:animate-none",
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  )
}

/** "New here": a small dot at the row's end (on the icon when collapsed). */
function NavDot() {
  return (
    <span
      aria-hidden
      className="bg-primary ml-auto size-2 shrink-0 rounded-full group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:top-1 group-data-[collapsible=icon]:right-1 group-data-[collapsible=icon]:size-1.5"
    />
  )
}

export type NavMainItem = {
  title: string
  url: string
  icon: React.ReactNode
  isActive?: boolean
  badge?: number
  /** Something new here, without a count (e.g. Yang baru). */
  dot?: boolean
  /** Its own rows in the right-click menu (e.g. a Leads site's Tidurkan). */
  menu?: TargetItems
  /** Listed under it even when there's only one (a wiki page's subpages;
   *  a project's single tab is the project itself, so it isn't). */
  nestOne?: boolean
  /** Page tabs (or a project's pages); listed under it while it's open. */
  items?: {
    title: string
    url: string
    isActive?: boolean
    badge?: number
  }[]
}

/** Memoized: the sidebar passes a memoized `items` array. */
export const NavMain = memo(function NavMain({
  label,
  items,
  slots,
}: {
  label?: string
  /** Rows that aren't links (e.g. Notifikasi), placed before item [index]. */
  slots?: Record<number, React.ReactNode>
  items: NavMainItem[]
}) {
  const [collapsed, setCollapsed] = useCollapsedNav()
  const t = useT("shell")
  // Only the group you're in is open; others open on demand (chevron) and
  // close again when you move on, so the menu stays short.
  const pathname = usePathname()
  const [expanded, setExpanded] = useState<string[]>([])
  useEffect(() => setExpanded([]), [pathname])

  return (
    <SidebarGroup>
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarMenu className="relative">
        {/* The active page's fill slides between rows (parents and tabs). */}
        <SlidingIndicator
          activeSelector="[data-active]"
          className="bg-sidebar-active rounded-full"
        />
        {items.map((item, index) => {
          const nested = (item.items?.length ?? 0) > (item.nestOne ? 0 : 1)
          const childActive = item.items?.some((sub) => sub.isActive) ?? false
          const here = Boolean(item.isActive) || childActive
          const open =
            nested &&
            (here ? !collapsed.includes(item.url) : expanded.includes(item.url))
          return (
            <Fragment key={item.url}>
              {slots?.[index]}
              <SidebarMenuItem>
                {/* Right-click: Buka / Buka di tab baru / Salin link. */}
                <ContextTarget
                  type="nav"
                  label={item.title}
                  href={item.url}
                  items={item.menu}
                >
                  <SidebarMenuButton
                    tooltip={item.title}
                    // With the tabs listed, the active tab is highlighted instead.
                    isActive={item.isActive && !(open && childActive)}
                    className={cn(
                      // The ink blends (icon, label), not the row: a
                      // project's tile (aria-hidden) keeps its white letter.
                      "not-data-active:[&>svg]:blend-ink not-data-active:[&>span:not([aria-hidden])]:blend-ink data-active:bg-transparent",
                      nested && "pr-8",
                    )}
                    render={<PrefetchLink href={item.url} />}
                  >
                    {item.icon}
                    <span className="truncate">{item.title}</span>
                    {item.dot && !item.badge && <NavDot />}
                    {/* The tabs show their own counts while listed. */}
                    {!open && (
                      <NavBadge
                        count={
                          item.badge ??
                          item.items?.reduce(
                            (n, sub) => n + (sub.badge ?? 0),
                            0,
                          )
                        }
                      />
                    )}
                  </SidebarMenuButton>
                </ContextTarget>
                {nested && (
                  <SidebarMenuAction
                    aria-label={
                      open
                        ? t("navCollapse", { name: item.title })
                        : t("navExpand", { name: item.title })
                    }
                    aria-expanded={open}
                    className="text-muted-foreground [&_svg]:blend-ink top-1.5! right-1.5"
                    onClick={() => {
                      // The current group remembers being closed; others
                      // just toggle for this visit.
                      if (here)
                        setCollapsed(
                          open
                            ? [...collapsed, item.url]
                            : collapsed.filter((url) => url !== item.url),
                        )
                      else
                        setExpanded(
                          open
                            ? expanded.filter((url) => url !== item.url)
                            : [...expanded, item.url],
                        )
                    }}
                  >
                    <ChevronRight
                      className={cn(
                        "transition-transform duration-200 ease-out motion-reduce:transition-none",
                        open && "rotate-90",
                      )}
                    />
                  </SidebarMenuAction>
                )}
                {nested && (
                  <Collapse open={open}>
                    <SidebarMenuSub>
                      {item.items!.map((subItem) => (
                        <SidebarMenuSubItem key={subItem.url}>
                          <ContextTarget
                            type="nav"
                            label={subItem.title}
                            href={subItem.url}
                          >
                            <SidebarMenuSubButton
                              isActive={subItem.isActive}
                              // Line the badge up with the parent row's chevron.
                              className={cn(
                                "not-data-active:blend-ink data-active:bg-transparent",
                                subItem.badge && "pr-1.5",
                              )}
                              render={<PrefetchLink href={subItem.url} />}
                            >
                              <span className="truncate">{subItem.title}</span>
                              <NavBadge count={subItem.badge} />
                            </SidebarMenuSubButton>
                          </ContextTarget>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </Collapse>
                )}
              </SidebarMenuItem>
            </Fragment>
          )
        })}
        {slots?.[items.length]}
      </SidebarMenu>
    </SidebarGroup>
  )
})

const COLLAPSED_KEY = "sidebar_collapsed_items"

/** Nested items are open by default; the ones closed are remembered. */
function useCollapsedNav() {
  const [collapsed, setCollapsedState] = useState<string[]>([])
  useEffect(() => {
    try {
      const saved = JSON.parse(
        window.localStorage.getItem(COLLAPSED_KEY) ?? "[]",
      )
      if (Array.isArray(saved)) setCollapsedState(saved)
    } catch {
      // Storage blocked or bad value: everything stays open.
    }
  }, [])
  const setCollapsed = (next: string[]) => {
    setCollapsedState(next)
    try {
      window.localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next))
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
  }
  return [collapsed, setCollapsed] as const
}
