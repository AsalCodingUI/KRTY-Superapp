# Navigation

Moving between pages and views: the sidebar, the in-app tabs,
page tabs, view and filter switches, paging, links and URL params. Live
examples: **/ui** → Navigasi.

## Use

| Need                                        | Use                                                                           | File                                                      |
| ------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------- |
| Tabs under a page title                     | `TabNavigation` + `TabNavigationLink active onClick`                          | `src/components/tab-navigation.tsx`                       |
| Tabs that are routes (`/x`, `/x/tab`)       | `TabNavigation` + `useTabRoute`                                               | `src/shared/hooks/useTabRoute.ts`                         |
| Switch 2–5 views / filters in place         | `SegmentedControl` (`fitContent` in toolbars)                                 | `src/components/segmented-control.tsx`                    |
| List / grid / table / kanban switch         | `ViewToggle` + `useViewMode(key)`                                             | `src/components/view-toggle.tsx`                          |
| Year + quarter filter                       | `QuarterFilter`                                                               | `src/components/quarter-filter.tsx`                       |
| Prev / next under a list                    | `ListPager`                                                                   | `src/components/list-pager.tsx`                           |
| Paging a DataTable                          | built in (`DataTablePagination`)                                              | `src/components/data-table/`                              |
| Name the page's tab (and the portal crumbs) | `useBreadcrumbs([{ label, href? }])`: the last step is the tab title          | `src/components/page-breadcrumbs.ts`                      |
| The tab row (app)                           | `SiteHeader` → `TabStrip`, `useAppTabsSync`                                   | `src/components/site-header.tsx`, `src/widgets/app-tabs/` |
| Back / forward in a tab                     | `TabHistoryButtons` (tab row)                                                    | `src/widgets/app-tabs/ui/AppTabs.tsx`                     |
| Open a link as a tab from code              | `window.dispatchEvent(new CustomEvent("krty:open-tab", { detail: { url } }))` | same                                                      |
| Breadcrumb row (portal only)                | `PortalShell`                                                                 | `src/page-slices/projects/ui/portal/PortalShell.tsx`      |
| Back ← before a page title                  | `PageHeader back={{ href, label }}`                                           | `src/components/page-header.tsx`                          |
| Sidebar                                     | `AppSidebar` → `NavMain`, `useProjectTree`, `SidebarNotices`, `NavUser`       | `src/components/app-sidebar.tsx`                          |
| Sidebar pages (per workspace)               | config, not JSX                                                               | `src/shared/config/workspaces.ts`                         |
| A notice card at the sidebar's bottom       | a hook returning `SidebarNotice` in `useNotices`                              | `src/components/sidebar-notices.tsx`                      |
| Phone top bar / Mac traffic-light strip     | `AppTopbar` (account: `AccountMenu`)                                          | `src/components/app-topbar.tsx`                           |
| Phone navigation                            | `MobileNav` → `FloatingTabBar`                                                | `src/components/mobile-nav.tsx`, `floating-tab-bar.tsx`   |
| Link to a page                              | `PrefetchLink` (lists, nav) or `Link prefetch={false}`                        | `src/components/prefetch-link.tsx`                        |
| Link that only changes the query            | `ParamLink` (`?entry=`, `?policy=`)                                           | `src/components/param-link.tsx`                           |
| State in the URL without a navigation       | `replaceUrl(href, push?)`                                                     | `src/shared/lib/url-params.ts`                            |
| A row's URL key, project / person URLs      | `linkKey`, `projectHref`, `employeeHref`, `findByLinkKey`                     | same                                                      |

## App tabs

The shell has no top bar from `md` up. The sidebar is two parts
(Obvious-style):

- **The rail** (`AppRail`, 60px, on the chrome): the sidebar toggle on
  top (level with the tab row; the Mac app's is by its traffic lights),
  12px under it one column of 32px buttons: the studio's mark (the plain
  PNG, `AppIcon variant="mark"`, a link to Beranda), then the workspaces
  (Kantor, Project; `WorkspaceRail`); at the bottom (`RailFooter`) Yang
  baru, Settings, the theme (`AppearancePopover`) and the account's
  avatar (`AccountMenu icon`); phones keep these in the sheet's footer.
  The workspace shown is filled, panel open or folded; a dot on one with
  something new. Picking another shows its pages and leaves the panel as
  it is (folded stays folded until the toggle); picking the one shown
  folds or opens the panel. The page sheet has no shadow.
- **The panel** (`AppSidebar`, 260px / 16.25rem, resizable 220–420),
  *inside the page sheet* (`PageSheet aside`), no line between it and
  the page (the gray meets the white); it folds to nothing (⌘B, the
  rail's toggle, the rail). The resize handle sits on that edge,
  invisible at rest: hovering shows a short rounded grip (4 × 32px,
  centred), darker while dragging; double-click resets. From the top: the workspace's name,
  12px above "+ Baru" (`NewMenu`: an
  outline button, full width, label centred; a dropdown of what you can
  start — cuti, event, catatan, project for PMs up — each opening its
  page's own form via `?new=1` / `useNewParam`) with the bell (icon only)
  beside it; then Cari (⌘K) as a plain row and the pages that are always
  there (`globalItems`: Beranda, Kalender, Tugas saya, Catatan saya); then the
  workspace's pages.

Phones have no rail: the sidebar is one sheet (the mark and "Kretya's
Workspace", + Baru, the top pages, Kantor | Project as a segmented pill
(`WorkspaceTabs`), the list, the footer with the theme).
Blocks (the top rows, the list, "Project aktif") sit 16px
apart, as on Obvious; + Baru sits 12px above Cari. Rows are pills (`rounded-full`), 32px tall (`h-8`, on the 4px grid), 2px
apart, 12px from the panel's edge; icons (14px, `size-3.5`) start 22px from the edge,
labels at 46px. In Project, "⌃ Project aktif" (a muted label with the
chevron before it, folding for the visit, open on every load) lists the projects.
The panel's bottom: notices, then one row: the account, What's new (dot
when unseen) and Settings as 32px icons (`size-8`) with tooltips. Theme and chrome
color are also in Settings → Tampilan, like the language. Above the page
sheet, on the chrome: ‹ › (the active tab's history), then the tabs,
level with the rail's mark.

- **Main** is the first tab and can't be closed. The sidebar and every
  plain link navigate the active tab, like a browser's.
- **New tabs**: ⌘ / Ctrl / middle click on an app link (opens in the
  background), the right-click menu's "Buka di tab baru", or `+` (opens
  Beranda). At most 10; the oldest background tab gives way.
- **Closing**: × on the tab, middle click, or right-click a tab → Tutup
  tab / Tutup tab lain (keeps Main and that tab) / Tutup semua tab (Main
  only, and it becomes active). Desktop app: ⌘W, ⌘⇧W.
- **History is per tab**: ‹ › and ⌘[ ⌘] move inside the active tab. A
  query change (filters, `?tab=`) replaces the entry, a new path adds one;
  `?settings=` is ignored.
- **Only the active tab renders.** The others are a URL, a title, an icon
  and a scroll offset (restored on return). Saved per user in localStorage.
- The tab title is the page's last step: `useBreadcrumbs` if the page sets
  it, else the project (+ section) or the sidebar section.
- **Look**: pills on the chrome (`h-8 rounded-control text-sm`, the sidebar rows'
  size, as in ChatGPT's shell; icon
  `size-3.5`; row `py-1.5`: 6px above and below, 44px). The active one
  is a raised white pill (`bg-chrome-active shadow-raised`) and has its ×; the
  others are plain text, `bg-chrome-hover` and × on hover. The row stays
  put; only the sheet below scrolls.
- **States**: the active tab shows a spinner in place of its icon until
  its page has rendered (switching, `+`, a just-opened tab); a tab not
  visited yet is named and iconed after its sidebar section, then after
  the page once it loads.
- **Speed**: the tab lights up on press (pointer down) and the route
  renders a frame later; every other tab's page is prefetched when the
  browser is idle (and again on hover), and with `staleTimes.dynamic: 30`
  switching back within 30s reuses the cached page. Tabs save to
  localStorage when idle, never during a switch.
- Desktop app only: ⌘T, ⌘W, ⌘⇧W, ⌘1–9, ⌃Tab (browsers keep those keys).
- Phones: no tab row; `MobileNav` as before.

## Tab options (use these)

On `TabNavigation` / `TabNavigationLink` (`src/components/tab-navigation.tsx`);
measured on /ui → Navigasi ("Diukur dari CSS yang jalan").

| Need                             | Use                           | Result                                                      |
| -------------------------------- | ----------------------------- | ----------------------------------------------------------- |
| Page tabs                        | `TabNavigation`               | text tabs `px-3 h-8`, `gap-1`, active on a sliding `bg-muted` pill, no line |
| (`plain`, `bleed`)               | kept for callers              | no effect since 2026-12-05 (there's no line)                |
| A count after the label          | `TabNavigationLink count={n}` | `text-tertiary-foreground ml-1.5 tabular-nums`, hidden at 0 |
| Keyboard focus                   | built in                      | `ring-2 ring-focus-ring` (same as fields)                   |

## Rules

**Tabs vs segmented vs view toggle**

- `TabNavigation`: the sections of a page (Ringkasan / Langganan,
  Berlaku / Draft). Text tabs, `text-sm font-medium`, `gap-1`, the
  active one on one sliding gray pill (`bg-muted rounded-full`), no line
  (workspace-style, 2026-12-05); the first label on the content edge,
  its pill overhanging by 12px. Sits right under `PageHeader`,
  before the content; `mb-4` (or the page's flex gap) below.
- `SegmentedControl`: a switch inside content or a toolbar (scope,
  period, Bulan / Minggu, form choices). Pill, `h-8`, 2px tray
  (`p-0.5`), items `px-2` (the same as `TabsTrigger`), sliding thumb.
  `shape="row"`: a `rounded-row` tray with the thumb nested inside
  (`rounded-nested`). `fitContent` unless it should fill its row. Not
  for page sections.
- `ViewToggle`: only list / grid / table / kanban, icons only; the choice
  is remembered per page with `useViewMode("<page>")`. Right side of the
  page toolbar.
- Never `Tabs` from `ui/tabs.tsx` (one leftover, see Migration).

**Tab labels**

- Text only (`showLeadingIcon={false}`), short nouns.
- A count after the label: `count={n}` (`text-tertiary-foreground ml-1.5
tabular-nums`, hidden at 0; badge.md).

**Where the state lives**

- A tab that is its own page (bookmarkable, server data): a route
  (`/finance`, `/finance/subscriptions`; `useTabRoute`).
- A filter or tab on one page's data: a query param, written with
  `replaceUrl` (no server round trip), default value = no param
  (`PoliciesPage` `?status=`).
- An open window over a list (detail sheet, dialog): `?<thing>=<linkKey>`
  with `ParamLink` or `replaceUrl(href, true)` so Back closes it.
- A per-person look preference (list vs grid): `useViewMode`
  (localStorage), not the URL.
- Param names in English, one per idea (`?period=2026-Q4`, `?project=`,
  `?member=`, `?task=`, `?report=`); row keys are `linkKey(name, id)`
  (`desain-logo-3f9a1c2b`). Old Indonesian names are renamed by the
  middleware (`LEGACY_QUERY_PARAMS`); never add new ones.

**Links**

- Anything that navigates is a link (`<a>`): a `Button` renders it with
  `nativeButton={false} render={<Link … />}`.
- `prefetch={false}` on every `next/link` (viewport prefetch runs the
  auth middleware); `PrefetchLink` prefetches on hover / focus / touch
  instead. Sidebar rows and list rows use `PrefetchLink`.
- `router.push` only after an action (created → go to it), not as a
  button's click handler for plain navigation.

**Breadcrumbs (now tab titles)**

- The app no longer draws a breadcrumb row: the tabs replaced it. The
  page's steps from `useBreadcrumbs` still matter: the last one names the
  tab. Going up a level is the page's own back link (`PageHeader back`).
- Pages add steps only for what's below the section (a folder, an edited
  item); don't repeat the section. The client portal keeps its crumbs.
- Exception: Kretya Wiki (nested pages, as Notion) draws its trail in the
  page's sticky title bar (`WikiCrumbs` in `PageHeader title`: Home ›
  parents › the page; first parent, …, last two when deep), instead of
  the ← back button.

**Sidebar**

- Pages come from `shared/config/workspaces.ts`: `globalItems` (the top
  block), each workspace's `items`, and `scopePages` (pages with no row of
  their own, named for tab titles and search). The active page is the
  longest matching href (or `match` prefix) across the top block, the
  open workspace and the project rows. Switching workspace only swaps the
  list; the page stays; opening a workspace's page selects its tab. One sliding active fill (`bg-sidebar-active`
  = `--chrome-selected`: a darker see-through fill, flat, no shadow)
  across rows. The white
  flat pill (no outline or shadow) is the active app tab; the tab row's
  icons (‹ ›, tabs, +) are all 14px.
- Sibling pages behind one row switch with `RouteScopes` as the page
  title: none left. Kalender is one page (yours and the team's: Timeline,
  Minggu, Bulan; /calendar/personal redirects), Sharing Santuy a row of
  its own in Kantor. Tugas saya and
  Catatan saya are rows of their own (the top block). Scopes are pages, so `TabNavigation plain` (links), never a
  SegmentedControl: the pill is kept for the view switch under them
  (Minggu / Bulan), so the two levels never look alike.
- Row extras: count `badge` (`NavBadge`, 99+), `dot` for "new" without a
  count (`NavDot`), sub-tabs listed under the open page.
- Projects (`useProjectTree`, active ones, plus the open project) under
  "Project aktif" in the Project tab; each opens in place to its pages (Dashboard, Tugas,
  Report …) on the tree line. The one you're in opens by itself, the
  others on their chevron. No separate project menu.
- Everything on the chrome is blended ink: labels and icons `blend-ink`,
  the tree line `chrome-border` (plus-darker light, plus-lighter in dark
  and the dark sidebar). Not an opaque hairline: it reads black on the
  dark sidebar. Exempt: the active row (its pill), colored tiles, the
  notice cards (opaque).
- Notices (update ready, download the Mac app): `SidebarNoticeCard`, at
  most two, by `NOTICE_PRIORITY`; hidden when collapsed to icons.

**Phones**

- `FloatingTabBar`: dark-glass pill of icon tabs at the bottom (filled
  icon when active, gliding bubble) + a round menu button; `md:hidden`.
  The sidebar and breadcrumbs don't show.

**Paging**

- `ListPager` under a `GroupedList`: "Halaman 2 dari 5" + ‹ › ghost
  icon-sm buttons, right-aligned, hidden for one page. `page` is
  1-based, `onPageChange` gets the zero-based index.
- DataTable pages itself (outline icon buttons, first / last on wide
  screens). Don't add a second pager.

## Don't

- `SegmentedControl` as page tabs, or `TabNavigation` as a form switch.
- `router.replace(\`${pathname}?${params}\`)`to store a filter when the
server doesn't read it:`replaceUrl`.
- `<Link href>` without `prefetch={false}` (or `PrefetchLink`).
- A `<button onClick={() => router.push(href)}>` for a plain link.
- Redrawing the tab line: `<div className="border-b"><TabNavigation
className="border-b-0">`: `plain` / `bleed`.
- A count written by hand in the label, or in a pill: `count`.
- New Indonesian query names (`?proyek=`).

## Good examples

- Page tabs with counts in `?status=`: `src/page-slices/policies/ui/PoliciesPage.tsx`
- Route tabs: `src/page-slices/performance/ui/PerformancePage.tsx` (`useTabRoute`), `src/page-slices/finance/ui/FinancePage.tsx` (one route per tab)
- View toggle + toolbar: `src/page-slices/projects/ui/ProjectsListPage.tsx`
- Query-only links: `src/components/param-link.tsx` users (What's new, Aturan)
- Pager: `src/page-slices/leave/ui/components/EmployeeLeaveList.tsx`
- Breadcrumb steps: `src/page-slices/projects/ui/workspace/ProjectLibrary.tsx` (`useBreadcrumbs`)

## Example

```tsx
const tab = (searchParams.get("status") as Tab | null) ?? "all"
const setTab = (next: Tab) => {
  const params = new URLSearchParams(searchParams.toString())
  if (next === "all") params.delete("status")
  else params.set("status", next)
  replaceUrl(params.size ? `${pathname}?${params}` : pathname)
}

<PageHeader title="Aturan" actions={<ViewToggle value={view} onValueChange={setView} />} />
<TabNavigation className="mb-4">
  {TABS.map((item) => (
    <TabNavigationLink
      key={item.value}
      active={tab === item.value}
      onClick={() => setTab(item.value)}
      count={counts[item.value]}
      showLeadingIcon={false}
    >
      {item.label}
    </TabNavigationLink>
  ))}
</TabNavigation>
```

## Migration notes

Done 2026-11-05 (local): `TabNavigationLink count` (the unused `badge`
pill removed; ClientsPage, PoliciesPage, MyTasksPage, ProjectTasks,
ProjectInvoices on it); `TabNavigation plain` (ProjectTasks,
StakeholderLeavePage) and `bleed` (PerformancePage, now with
`showLeadingIcon={false}`); MyTasksPage's `border-b` wrapper removed;
tab focus ring `ring-2 ring-focus-ring` (and the sidebar notice's
`ring-[var(--ring)]`); `prefetch={false}` on the last 14 `next/link`s
(PortalShell ×4, PortalOverview, MyTasksPage, InvoiceEditorDialog,
ProjectScoringView, BriefDialog, LeaveRules ×2, NotificationsPanel,
error / not-found views), `FloatingTabBar` on `PrefetchLink`;
ReviewResult `Tabs` → `SegmentedControl`. `replaceUrl` where the route
doesn't read the param: ClientsPage (`?status=`, `?client=`; the route
takes no `searchParams`), ContractsPage (`?contract=`, same),
ProjectTasks (`?task=`), ProjectReports (`?report=`), ProjectLibrary
(`?folder=`, `push` so Back goes up a folder) — the project routes pass
the query to `resolveProjectRef` only to keep it on a redirect.
Kept on the router (the server reads the param): EmployeeDashboard
`?period=` (`dashboard/page.tsx` loads the quarter's data), TeamsPage
`?page=` (`teams/page.tsx` pages the query).
Still open: spacing below tabs (`mb-4` vs `gap-6` vs none), ViewToggle as
an icon-only SegmentedControl, one pager look, NavProject's lead tag, the
`ring-[var(--ring)]` focus rings outside navigation (WhatsNewPage /
WhatsNewEditor chips, SettingsDialog nav).
The older list below is kept for reference.

Found Nov 2026; fix in place, then delete the line. Paths under `src/`.

**Tabs**

- Tab line redrawn by a wrapper: `page-slices/projects/ui/my-tasks/MyTasksPage.tsx:364`
  (`border-b` + `TabNavigation border-b-0`), `performance/ui/PerformancePage.tsx:134`
  (`bleed gutter-x border-b`, full-bleed line) → one way; if full-bleed
  lines are wanted, add a `bleed` prop to `TabNavigation`.
- Tabs with no line in a toolbar: `projects/ui/workspace/ProjectTasks.tsx:384`,
  `leave/ui/StakeholderLeavePage.tsx:1105` (`border-b-0`) → a `plain`
  variant on `TabNavigation`, or `SegmentedControl` if they're filters.
- Spacing below tabs differs: `mb-4` (ClientsPage, PoliciesPage),
  `mb-8` (UiDocsPage), parent `gap-6` (ProjectInvoices:469), none
  (FinancePage:235) → `mb-4` / the page gap, one value.
- `components/tab-navigation.tsx:143`: unused `badge` pill; 5 pages
  hand-write the count span (see badge.md) → `count` prop.
- `components/tab-navigation.tsx:110`: focus ring `ring-ring/30 ring-3`
  differs from the app's `ring-2 ring-focus-ring`.
- `performance/ui/review/ReviewResult.tsx:188`: `Tabs` (ui/tabs) →
  `SegmentedControl` + conditional content.
- Missing `showLeadingIcon={false}`: `performance/ui/PerformancePage.tsx:137`,
  `leave/ui/StakeholderLeavePage.tsx:1106` (harmless today, no icon).

**URL state** (`router.replace/push` for a query the server doesn't read → `replaceUrl`)

- `app/(main)/dashboard/components/EmployeeDashboard.tsx:89,96` (quarter),
  `page-slices/clients/ui/ClientsPage.tsx:98` (`go`),
  `contracts/ui/ContractsPage.tsx:104`, `projects/ui/workspace/ProjectReports.tsx:74`,
  `projects/ui/workspace/ProjectTasks.tsx:160`, `projects/ui/workspace/ProjectLibrary.tsx:414`,
  `teams/ui/TeamsPage.tsx:57`. Check each page's server component first:
  keep the router where the server filters by the param.

**Links without `prefetch={false}`**: listed in button.md (Links).

**View switch look**

- `ViewToggle` and `SegmentedControl` draw the same thumb two ways
  (`dark:bg-muted/60` + raw `<button>`s vs `dark:bg-muted` +
  `ToggleGroup`) → make `ViewToggle` an icon-only `SegmentedControl`.

**Pagers**

- `ListPager` is ghost icon-sm, `DataTablePagination` outline icon (with
  an extra `sr-only` span next to `aria-label`) → one look.

**Sidebar**

- `components/nav-project.tsx:124` lead tag hand-made (badge.md).
- `components/sidebar-notices.tsx:121` dismiss × is a raw button (fine,
  floating); its `focus-visible:ring-[var(--ring)]` (`:90`) → the app
  focus ring.
