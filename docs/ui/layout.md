# Page layout

How a screen is put together: the app shell (top bar, sidebar, the page
sheet, banners), a page's header and sections, stat bands, the minimal
screens (sign in, brief, report, 404), fullscreen routes, the Mac and
Windows apps, phones and print. Live examples: **/ui** → Layout.

## Use

| Need                                    | Use                                                         | File                                                       |
| --------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------- |
| The app around every signed-in page     | automatic (`(main)` layout)                                 | `src/app/(main)/layout.tsx`                                |
| A page's title, ← back, actions         | `PageHeader title back actions` (its own spacing)            | `src/components/page-header.tsx`                           |
| Extra breadcrumb steps (Aturan › Edit)  | `useBreadcrumbs([{ label, href }])`                         | `src/components/page-breadcrumbs.ts`                       |
| Headline numbers under the title / tabs | `StatStrip items aside orEmpty`                             | `src/components/stat-strip.tsx`                            |
| The page sheet (app and client portal)  | `PageSheet mac` + `pageSheetContentClassName`               | `src/components/page-sheet.tsx`                            |
| Numbers on cards (dashboards, dialogs)  | `StatTiles items variant="tiles" \| "strip"`                | `src/components/stat-tiles.tsx`                            |
| A quiet heading inside a page           | `SectionTitle extra actions`                                | `src/components/section-title.tsx`                         |
| A titled block around a table           | `TableSection title description actions`                    | `src/components/table-section.tsx`                         |
| Full-width padding on the page          | `gutter-x` (and `bleed` for a band past the content edge)   | `src/app/globals.css`                                      |
| A pane that scrolls                     | `scroll-pane` (+ `pane-px-5` for its own padding)           | `src/app/globals.css`                                      |
| A page outside the app (sign in, PIN)   | `MinimalScreen` + `MinimalCard` + `screen*Class`            | `src/components/minimal-screen.tsx`                        |
| 404 / error                             | `NotFoundView` / `ErrorView` (`StatusPage`)                 | `src/components/not-found-view.tsx`, `status-page.tsx`     |
| Inside Kretya Flow (desktop app)?       | `useMacChrome()` (Mac chrome), `useDesktopShell()` (either) | `src/components/desktop-shell.tsx`                         |
| Phone or not, in JS                     | `useIsMobile()` (under 768px) — prefer CSS `max-md:`        | `src/hooks/use-mobile.ts`                                  |
| A printable page                        | a `(fullscreen)` route with its own `@page` CSS             | `src/page-slices/projects/ui/invoice/InvoicePrintPage.tsx` |

## Anatomy

```
SidebarProvider  bg-chrome h-svh flex-col                      (tinted chrome)
├─ AppTopbar      phones only (56px): brand · bell · account. Mac: 52px strip,
│                  traffic lights + sidebar toggle + the tab row
├─ row            md:pr-2 md:pb-2 (Mac md:pr-1.5 md:pb-1.5)
│  ├─ AppSidebar  18rem (resizable, min 248px), rail 3.25rem (52px), hidden < md
│  │  header: brand · workspace tabs + bell · search (outline pill)
│  │  bottom: notices · What's new · Settings · account · theme / chrome color
│  └─ column
│     ├─ PageSheet header: SiteHeader, the app's tabs as a 44px bar on the
│     │              sheet's white (a fade under it), only with 2+ tabs or the
│     │              panel folded (then it also holds ◫ ‹ ›); + after the tabs; the active tab
│     │              a gray pill, 13px (--app-tabs-height);
│     │              the sheet meets the window's top, right and bottom edges
│     │              (PageSheet flush: only the corners toward the sidebar round);
│     ├─ AppBannerStack  between the tabs and the sheet, as wide as the sheet;
│     │                  publishes --app-banner-height (view-as, announcements)
│     │              fixed: only the sheet scrolls (widgets/app-tabs)
│     └─ PageSheet   SidebarInset, no shadow (components/page-sheet.tsx)
│        SidebarInset  scroll-pane · md:rounded-dialog (Mac 10px) · md:pt-6
│        └─ content    gutter-x flex-col gap-5 · md:pt-5 · md:pb-8 (phones pb for the tab bar)
│           └─ WorkspaceTransition › Suspense › the page
└─ MobileNav      floating tab bar, phones only (md:hidden)
```

The page sheet is the only scroller: the window never scrolls, the tab
row and sidebar stay. Right sheets and the docked side panel float 8px
inside it (see overlay.md).

## Rules

**Page**

- A page is `<div className="flex flex-col">` that starts with
  `PageHeader` (a 36px title row, `text-page-title` 18px medium, 20px
  from the sheet's top, `pb-4`). Then, in this order when present:
  `TabNavigation`, `StatStrip` (`my-4`; no top margin right under
  `PageHeader`, whose `pb-4` is already the 16px), a filter/search row (`mb-4`),
  the content. Every step is 16px (audit 2026-12-05): no `pt-*` on a tab
  body or toolbar, no `gap-*` on the page root to space these, no
  hairline under the header or tabs. Loading skeletons copy the same
  rhythm (`min-h-9 pb-4` title row, pill tabs bled `-mx-3`).
- One left edge: the title, tab text, stat labels and the list's first
  column all start on the gutter. Fills (tab pills, the stats card, the
  list header band, row hovers) overhang it by `--bleed` (12px) on both
  sides; text never moves. Full width on the gutter; no `mx-auto max-w-*` page container
  (documents in dialogs read at `max-w-3xl`).
- One `h1` per page and it is `PageHeader`'s (`text-heading text-page-title
  font-medium`, 18px, in a 36px row; compact, 2026-12-05). No
  semibold / bold titles: medium is the heaviest weight. No description under the title
  (`description` is deprecated and ignored).
- Back: `back={{ href, label }}` (or `onClick`) — a square outline
  `icon-sm` ← with a "Kembali ke …" tooltip. Use it on detail pages that
  have one obvious parent (process editor, employee KPI, library folder).
- Actions: right of the title, `gap-2`, the main action last
  (`Button` default variant), icon buttons with a `Tooltip`.
- Don't add bottom padding to the page root; the layout gives `md:pb-8`
  (and room for the tab bar on phones).
- Same padding on every page: the title row sits 20px below the sheet's
  top (the sheet's `md:pt-5`); the sides are the gutter, and the last
  block ends 32px above the sheet's bottom (the layout's `md:pb-8` only);
  blocks are 20px apart (`gap-5`). No `pb-*` on the last block either (a
  `pb-4` wrapper around the list or grid makes it 40px).
- A page without a `PageHeader` that fills the sheet (calendar,
  `data-sheet-fill`) puts its first bar where a title row would: a 36px
  row 20px down (`lg:pt-5`), clear of the tabs' 24px fade, level with
  every other page's title.

**Gutter and bleed**

- `--page-gutter`: 1.25rem on phones (never under `--bleed` 0.75rem), 2rem
  (32px) from md (sheet-filling pages keep 1.5rem),
  minus the scrollbar width
  (`--sbw`), set once on `SidebarInset`. Use `gutter-x`; never hard-code
  `px-10` on a page.
- Bands that overhang use `bleed gutter-x` (tabs have no line under
  them on any page; the stats are a card on the content edge):
  pulled `--bleed` past the content edge, content still on the gutter.
- Lists, tables, grids, boards, the search field and buttons all sit on
  the content edge, so a view toggle never changes the width. Lists and
  tables keep their 12px room inside the rows (`list-bleed`, built into
  `GroupedList` and `ui/table.tsx`); row text sits 12px in from the title.

**Scroll panes** (`globals.css`)

- Anything that scrolls vertically is `scroll-pane` (keeps the scrollbar's
  room on both sides, so left and right spacing match). With its own side
  padding: `scroll-pane pane-px-5` (not `px-5`). Inside a padded box:
  `scroll-pane scroll-pane-bleed-1`. A header that must line up with it:
  `scroll-gutter-match`. Short menus and pickers: `no-scrollbar`.

**Sections**

- `SectionTitle` (`pt-6 pb-3`, `text-sm`, count in tertiary): a heading
  between parts of one page. `TableSection`: a title over a table
  (`text-sm font-medium`, `pb-1`). `HomeCard` / `Panel`: a block on a card
  surface (see components.md).
- A tab's actions (Kunci periode, Buka periode, Tambah slot, + Kompetensi)
  sit on the right of the tabs row, never beside the stats or above the
  list: the page wraps its tabs in `TabActionsRow`, the tab renders them
  in `TabActions` (components/tab-actions.tsx; `StatStrip`'s `aside`
  goes there on its own). No intro text or filter bar between the tabs
  and the stats.
- `StatStrip`: one outlined card (`stat-strip`: card surface, 1px
  border, `rounded-card`) split into cells (`stat-tile`, `--bleed` sides,
  `py-3.5`):
  label (`text-sm` muted) over value (`text-stat font-normal
  tabular-nums`, `RollingValue`). From lg one row with a light hairline
  between cells (`divide-border/60`); below, 2–3 columns. `my-4`, bled by
  `--bleed` so the first label sits on the gutter. Directly under the header or tabs. `aside`
  puts controls on the right (the main action, "process all"); `orEmpty`
  shows the dashed mark for a missing value; a value may be a `Skeleton`.
- `StatTiles`: the same numbers on cards (`surfaceClassName`), 2–4 columns;
  `variant="strip"` is one card split into cells.

**Minimal screens** (no app around: `/login`, `/b/…` brief, `/p/…` PIN,
`/r/…` client report, `/desktop/connect`, update password, 404 / error)

- `MinimalScreen` (darker field + animated `BrandBackdrop` + a
  `ScreenControls` pill top right, theme toggle by default) holding one
  `MinimalCard` (`max-w-lg rounded-[24px] px-6 py-12 sm:px-10 sm:py-14`,
  frosted via `GlassLayer`, content centred in `max-w-sm`).
- Inside: `AppIcon` with `screenLogoClass`, an `h1` with
  `screenTitleClass`, text with `screenTextClass`, controls with
  `glassControlClass`. Not for anything signed-in.

**Fullscreen routes** (`src/app/(fullscreen)`: no sidebar, no top bar)

- Minimal screens, the client portal (`/p/…`, its own `PortalShell` on
  the same `PageSheet`), print pages, the desktop-app helpers
  (`/desktop`, `/auth/desktop*`, `/menubar`), the 360 review form, dev
  labs (`/shadow-lab`). A new full-window flow goes here, not in `(main)`.

**Desktop app (Kretya Flow)**

- The shell comes from the `krty_shell` cookie (`mac` | `windows`), read
  in the layout so the first paint is right.
- Mac (`useMacChrome()`): no title bar and no top strip; the sidebar
  column's 44px top row (`ShellTopRow`, components/shell-controls.tsx)
  holds the traffic lights, ◫ ‹ › and + and drags the window (◫ after
  the lights, ‹ › + at the right edge, in line with the header icons below); the page
  sheet runs the window's full height, flush with its right edge (square
  corners there, 14px toward the sidebar); chrome is a translucent wash over the window blur (80% light, lightened
  with white; dark 65–80%); the page sheet
  radius is 10px, 6px from the window edge; right sheets and the side
  panel sit 14px from the edges (`DESKTOP_CSS` in the layout). ⌘[ / ⌘]
  go back / forward.
- Panel folded (md up, web and Mac): no floating sheet. The chrome takes
  the page's white and the page sits flush on it (no corners, no
  shadow); a hairline right of the rail, from below the top row, is the
  only edge. ◫ stays at the same x as when open (web: on the rail's top row; Mac:
  past the traffic lights); ‹ › + move to the row above the page
  (`SiteHeader`), beside ◫ in the Mac app. The dark sidebar (Tampilan) folds to white the same way (data-dark-chrome
  is only on while the panel is open). Folding and
  opening animate as one, 200ms ease-out (panel width, chrome colour,
  corners, rail hairline; off with reduced motion). Rules in globals.css
  (end of file).
- Tabs bar: no hairline under it; a 24px fade of the sheet's white
  (linear gradient) that the page scrolls out under (Linear's).
- Tabs: + sits right after the last tab; with fewer than two tabs (no
  strip) it's in the controls by ◫ ‹ ›.
- Windows: keeps the web layout and title bar; `useDesktopShell()` is
  true for things both apps share (theme sync, "open in browser").
- Branch on these hooks only for chrome; pages look the same everywhere.

**Responsive**

| Breakpoint    | What changes                                                                                                                            |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| < 640 (`sm`)  | Dialogs become bottom sheets; dialog widths apply from `sm:`                                                                            |
| < 768 (`md`)  | No sidebar, no breadcrumb row; `MobileNav` tab bar; page sheet rounded on top only (`max-md:rounded-t-3xl max-md:pt-2`); gutter 1.25rem |
| ≥ 1024 (`lg`) | Docked side panels (My notes) leave the flow and float right                                                                            |
| ≥ 1280 (`xl`) | Gutter 32px (as md)                                                                                                                               |

- Phones get a reduced app: the tab bar (today, my tasks, calendar,
  leave) and pages reached from links. Mark desktop-only entries
  `max-md:hidden` (e.g. `HomeAction desktopOnly`).
- Responsive layout in CSS (`max-md:` / `md:`); `useIsMobile()` only when
  the component tree itself must change (sheet side).

**Print**

- A print page is a `(fullscreen)` route: screen = grey field + toolbar +
  the paper (`bg-white shadow-(--elev-3)`); `@media print` hides the
  toolbar, removes shadow and background, `@page { size: A4; margin: 0 }`,
  `print-color-adjust: exact`, `break-inside: avoid` on blocks. It calls
  `window.print()` once its assets (QR) are loaded.

## Don't

- A page heading made by hand (`<h1 className="text-2xl …">`) or a second
  large heading; a description line under the title.
- `px-*` / `mx-auto max-w-*` on a page instead of the gutter.
- `overflow-y-auto` + `px-5` on a scrolling pane (spacing goes uneven);
  `scroll-pane pane-px-5`.
- Copying the stat-strip markup (`stat-strip` + `stat-tile` cells) into a
  page; use `StatStrip`. Copying the page sheet's classes; use `PageSheet`.
- A sticky page header with `backdrop-blur` (the sheet scrolls under it
  and the blur repaints every frame).
- Checking `navigator.userAgent` for the desktop app; use the hooks.
- `pb-*` on the page root or its last block (to clear the tab bar, or as
  bottom room); the layout does it.

## Good examples

- Header + stats + search + list: `src/page-slices/teams/ui/TeamsPage.tsx` (header part)
- Header with view toggle and main action: `src/page-slices/projects/ui/workspace/ProjectInvoices.tsx`
- Back button: `src/page-slices/performance/ui/kpi/EmployeeKpiPage.tsx`
- Breadcrumb steps + back: `src/page-slices/processes/ui/ProcessEditorPage.tsx`
- Minimal screen: `src/app/(fullscreen)/login/page.tsx`
- Print: `src/page-slices/projects/ui/invoice/InvoicePrintPage.tsx`

## Example

```tsx
<div className="flex flex-col">
  <PageHeader
    className="pt-6 pb-4"
    title={t("invoice")}
    back={{ href: "/projects", label: t("projects") }}
    actions={
      <Button>
        <RiAddLine data-icon="inline-start" />
        {t("new")}
      </Button>
    }
  />
  <StatStrip
    items={[
      { key: "open", label: t("open"), value: 4 },
      { key: "paid", label: t("paid"), value: "Rp 48 jt" },
    ]}
  />
  <SectionTitle extra={rows.length}>{t("thisMonth")}</SectionTitle>
  <GroupedList>…</GroupedList>
</div>
```

## Migration notes

Done 2026-11-05 (local): `PageSheet` (`src/components/page-sheet.tsx`:
shadow layer, gutter / bleed / `--sbw` variables, radius, Mac 10px
corner, plus `pageSheetContentClassName`) used by `(main)/layout.tsx` and
`PortalShell.tsx` (each keeps its own bottom room for its tab bar; the
portal keeps `max-md:shadow-raised`, the app `max-md:pt-2`);
`MAC_SHEET_RADIUS` moved there. `StatStrip` got `aside` and `orEmpty`
(item `key` optional, the value is a `div` so a `Skeleton` fits);
`StatBand` deleted and its users (ProjectAssessment, ReviewMonitoring,
OneOnOne ×2, TeamKpiList) and the MembersAccessSettings copy are
`StatStrip` (Members' numbers now roll like every strip). `HomeGreeting`
renders `PageHeader` (`pt-0 pb-0`, `HomeColumn` spaces it). PageHeader's
`description` prop removed. TableSection comment says it is DataTable's
own header. `(fullscreen)/layout.tsx` comment in English.

Left: `EmployeeLeavePage` balances (a `dl` with a "rules" button inside
the label and a 3-column phone grid; not the StatStrip markup).
FinancePage's `gap-4` + `PageHeader pb-0` gives the same 16px as `pb-4`
(left as is). Phone breakpoint (640 vs 768) still needs a decision.
The older list below is kept for reference.

- The stat-strip markup is copied instead of `StatStrip`:
  `src/page-slices/teams/ui/TeamsPage.tsx:160`,
  `src/page-slices/leave/ui/StakeholderLeavePage.tsx:1132`,
  `src/page-slices/settings/ui/MembersAccessSettings.tsx:487`, and
  `StatBand` in `src/page-slices/performance/ui/list.tsx:112` (used by
  `OneOnOne.tsx`, `ReviewMonitoring.tsx` and cross-slice by
  `projects/ui/workspace/ProjectAssessment.tsx`) → add `aside` and
  `orEmpty` to `StatStrip`, replace all four, delete `StatBand`.
- `src/app/(main)/dashboard/components/home-card.tsx:20` `HomeGreeting`
  repeats `PageHeader`'s `h1` classes → `PageHeader title`.
- `src/page-slices/finance/ui/FinancePage.tsx:149-151` — root `gap-4 pb-6`
  and `PageHeader className="pt-6"` (no `pb-4`) → `flex flex-col` +
  `pt-6 pb-4` like every page.
- `src/page-slices/ui-docs/ui/UiDocsPage.tsx:28` — `TabNavigation
className="mb-8"` (other pages put content right under the tabs) → fine
  for the docs page; don't copy.
- `src/app/(fullscreen)/performance-review/new/ClientPage.tsx:67` — own
  sticky header with `backdrop-blur`, own `mx-auto max-w-2xl` column and an
  `h1 text-lg` → `PageHeader back` in a plain column, or a `MinimalScreen`.
- `src/page-slices/projects/ui/portal/PortalShell.tsx:219-263` copies the
  page sheet (`SidebarInset` gutter variables, shadow layer, content
  wrapper) with small drifts (`max-md:rounded-t-[28px]` vs
  `rounded-t-3xl`, `pb-6` vs layout, `max-md:pb-[calc(8rem+…)]` vs
  `6.5rem`) → one `pageSheetClassName` / `PageSheet` shared by both shells.
- Two "phone" breakpoints: CSS `max-sm` (640) for dialogs vs `md` (768)
  for navigation and `useIsMobile()` → document 768 as "phone" and move
  the dialog sheet to `max-md`, or keep 640 and say so in overlay.md
  (needs a decision).
- `src/components/table-section.tsx` — only used inside
  `components/data-table/data-table.tsx`; its `@example` shows `<Table>`
  and a `description` nobody passes → keep it DataTable-internal (or fold
  into `SectionTitle`), fix the comment.
- `PageHeader` `description` prop is deprecated and ignored
  (`page-header.tsx:29`) and no caller passes it → remove it from the type.
- `src/app/(fullscreen)/layout.tsx:6` — comment in Indonesian ("Layout
  tanpa sidebar…") → English like the rest of the code.

## List | detail pages (SplitPane)

`src/components/split-pane.tsx`: Catatan saya, Tugas saya. From lg the
list column (320px; Tugas 384px) and the detail fill the page sheet edge
to edge (the sheet's padding taken back, no scrollbar room kept: the
sheet doesn't scroll, each pane does), a full-height hairline between.

- The list: `SplitPaneHead` (`SplitPaneTitle`: 36px, 20px from the top
  from lg, the page title size like `PageHeader`, a quiet count, actions
  right; then search `splitPaneSearchClassName` / filters), then
  `SplitPaneScroll` (ends fade) with rows on `splitPaneItemClassName`
  (the open one filled like the sidebar's active row, focus ring inside).
- The detail: `SplitPaneDetail`, its own bar first (36px row, 20px from
  the top, level with the list's title). Below lg the panes
  stack; a list whose detail is heavy (Tugas) opens the dialog instead.

The calendar fills the sheet the same way (`sheetFillClassName` +
`data-sheet-fill`): one bar on top (the toolbar: Timeline / Minggu / Bulan, the
range, filters, new event; a 36px row 20px down like a title row),
the grid under it edge to edge with no card. Below lg: the old stack.
