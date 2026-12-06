import { IdlePrefetch } from "@/components/idle-prefetch"
import { WorkspaceTransition } from "@/components/page-transition"
import { AppRail, AppSidebar } from "@/components/app-sidebar"
import { AppTopbar } from "@/components/app-topbar"
import { ShellTopRow } from "@/components/shell-controls"
import { WorkspaceNavProvider } from "@/components/workspace-nav"
import { SiteHeader } from "@/components/site-header"
import { PageSheet, pageSheetContentClassName } from "@/components/page-sheet"
import { SidebarProvider } from "@/components/ui/sidebar"
import { Spinner } from "@/components/ui/spinner"
import { AppBannerStack } from "@/widgets/app-banner/ui/AppBanner"
import { AnnouncementBanner } from "@/widgets/app-banner/ui/AnnouncementBanner"
import { ImpersonationBanner } from "@/widgets/impersonation/ui/ImpersonationBanner"
import { DesktopShellProvider } from "@/components/desktop-shell"
import { ContextMenuAppScope } from "@/shared/context-menu"
import { UndoShortcuts } from "@/shared/undo"
import { NotificationsLive } from "@/widgets/notifications/ui/NotificationsLive"
import { LeadsPreloader } from "@/page-slices/leads/ui/LeadsPreloader"
import { SettingsHost } from "@/widgets/settings/ui/SettingsHost"
import {
  DESKTOP_SHELL_COOKIE,
  parseDesktopShell,
} from "@/shared/lib/desktop-shell"
import { getSessionContext } from "@/shared/lib/session-context-server"
import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from "@tanstack/react-query"
import { cookies } from "next/headers"
import { cn } from "@/lib/utils"
import { MobileNav } from "@/components/mobile-nav"
import { Suspense } from "react"

/**
 * Inside KRTY for Mac: the window's toolbar is 52pt (macOS's unified
 * toolbar, where it centres the traffic lights), so the top bar matches;
 * the right-hand sheets and panels sit 8px inside the page, as on the web; the chrome (sidebar and top bar) is see-through over the
 * window's native blur, its wash leaning a little to the theme color (near
 * white when neutral). The page stays solid.
 */
// As on the web: 8px inside the page on every side, the corner the page's
// own (10px, squircle-scaled): --nest-r is that plus the 8px gap.
const CORNER = "right:14px;bottom:14px;--nest-r:calc((10px + 0.5rem) * var(--corner-k,1))"
const DESKTOP_CSS =
  `@media (min-width:768px){[data-slot="sheet-content"][data-side="right"]{${CORNER}}}` +
  `@media (min-width:1024px){[data-slot="side-panel"]{${CORNER}}}` +
  // The shell never scrolls the document (its panes do): a tooltip or popup
  // near the bottom could otherwise scroll it, sliding the page out from
  // under the Leads web view.
  "html,body{background:transparent;overflow:hidden}" +
  // The sheet's corners (painted in WebKit, globals.css): round toward the
  // sidebar, square where it meets the window's edges.
  ':root [data-paper]{--sheet-r:14px;--sheet-tr:0px;--sheet-br:0px}' +
  // A wash of the chrome over the window's blur, translucent: 80% in
  // light, 65–80% in dark (up with the color), so the blur always shows.
  // In light it's lightened with white, 85% neutral down to 20% at full
  // color: the window blur under it is gray, but a colored chrome with
  // much white would wash out to a pale pastel.
  '[data-slot="sidebar-wrapper"]{background-color:color-mix(in oklab,color-mix(in oklab,#fff calc(85% - var(--tint-c) * 65%),var(--chrome)) 80%,transparent)}' +
  '.dark [data-slot="sidebar-wrapper"]{background-color:color-mix(in oklab,var(--chrome) calc(65% + var(--tint-c) * 15%),transparent)}' +
  // The dark sidebar (Tampilan) in light mode: the same see-through wash
  // as dark mode's chrome (over a dark window blur: DesktopThemeSync).
  ':root[data-dark-chrome]:not(.dark) [data-slot="sidebar-wrapper"]{background-color:color-mix(in oklab,oklch(calc(0.21 + var(--tint-c) * 0.05) calc(var(--tint-c) * 0.09) var(--tint-h)) calc(65% + var(--tint-c) * 15%),transparent)}' +
  // (Not the panel inside the page sheet: it keeps its own fill.)
  '[data-slot="sidebar"]:not([data-inline]) [data-slot="sidebar-inner"]{background:transparent}'

function PageFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Spinner className="size-8" />
    </div>
  )
}

export default async function Layout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const [cookieStore, session] = await Promise.all([
    cookies(),
    getSessionContext(),
  ])
  const shell = parseDesktopShell(cookieStore.get(DESKTOP_SHELL_COOKIE)?.value)
  // The Mac app's own chrome (see DESKTOP_CSS); Windows keeps the web's.
  const desktop = shell === "mac"
  // The viewer, resolved here: the sidebar, badges and pages that key off
  // ["session-context"] start at once instead of after a browser fetch.
  const queryClient = new QueryClient()
  queryClient.setQueryData(["session-context"], session)
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DesktopShellProvider value={shell}>
        {/* The right-click menu gets the viewer's access, ⌘K and AI. */}
        <ContextMenuAppScope />
        {/* ⌘Z / ⌘⇧Z across the app (shared/undo). */}
        <UndoShortcuts />
        {/* New notifications live, and their sound: once for the app. */}
        <NotificationsLive />
        {/* Kretya Flow: Leads' sites load in the background (notifications). */}
        <LeadsPreloader />
        {/* The sidebar's pages, prefetched while idle (instant changes). */}
        <IdlePrefetch />
        <Suspense>
          <SettingsHost />
        </Suspense>
        {desktop && (
          // A new href whenever the rules change: React keeps a hoisted
          // style by its href.
          <style
            href={`krty-desktop-${DESKTOP_CSS.length}`}
            precedence="default"
          >
            {DESKTOP_CSS}
          </style>
        )}
        <SidebarProvider className="bg-chrome h-svh min-h-0 flex-col overflow-hidden">
          <WorkspaceNavProvider>
            <AppTopbar />
            {/* Sidebar and page stay siblings: the inset styles key off the sidebar.
            Top bar and sidebar share the tinted chrome; the page floats on it
            as one rounded sheet (Arc style). */}
            {/* Workspace-style frame (md up): the sidebar column on the
                chrome (its top row holds the controls, the Mac app's
                traffic lights), the page one white sheet beside it, the
                window's full height unless the tab row is shown
                (site-header.tsx: two or more tabs, or the panel folded). */}
            <div
              data-shell-row=""
              className="flex min-h-0 w-full flex-1"
            >
              <div className="hidden min-h-0 shrink-0 flex-col md:flex">
                <ShellTopRow />
                <div className="flex min-h-0 flex-1">
                  {/* The rail (workspaces, theme), then the panel (on
                      phones a sheet, portaled out of this hidden column). */}
                  <AppRail />
                  <AppSidebar />
                </div>
              </div>
              {/* min-h-0: the sheet scrolls inside the column instead of
                  growing it past the window. The sheet meets the window's
                  top (no tab row), right and bottom edges. */}
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {/* Banners (view-as, announcements): on the chrome above
                    the sheet, as wide as it. */}
                <AppBannerStack>
                  <ImpersonationBanner />
                  <AnnouncementBanner />
                </AppBannerStack>
                <PageSheet
                  mac={desktop}
                  flush
                  // The app's tabs: a bar on the sheet's top (2+ tabs, or
                  // the panel folded: site-header.tsx).
                  header={
                    <Suspense>
                      <SiteHeader />
                    </Suspense>
                  }
                  // The title row 20px down.
                  className="max-md:pt-2 md:pt-5"
                >
                  <div
                    className={cn(
                      pageSheetContentClassName,
                      "pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-8",
                    )}
                  >
                    <WorkspaceTransition>
                      <Suspense fallback={<PageFallback />}>
                        {children}
                      </Suspense>
                    </WorkspaceTransition>
                  </div>
                </PageSheet>
              </div>
            </div>
          </WorkspaceNavProvider>
          {/* Phones: the essentials, from a tab bar at the bottom. */}
          <MobileNav />
        </SidebarProvider>
      </DesktopShellProvider>
    </HydrationBoundary>
  )
}
