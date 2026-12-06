import { SidebarInset } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"
import type * as React from "react"

/** The sheet's corner on the web. */
// 10px squircled (reads ~8px), every corner alike.
const SHEET_RADIUS = "md:rounded-lg"

/** The page sheet's corners in the Mac app (ChatGPT's): 14px, the bottom
 *  and top right 10px (parallel to the window's 16pt corners, 6px in). A native
 *  size, so not a radius role. The page scroller itself is painted
 *  (globals.css, --sheet-*; the Mac shell sets the same values). */
const MAC_SHEET_RADIUS = "md:rounded-[14px]"

/** Flush with the window's top, right and bottom edges (the app's
 *  layout): only the corners facing the sidebar are round. */
const FLUSH = "md:rounded-r-none md:[--sheet-tr:0px] md:[--sheet-br:0px]"

/**
 * The scrolling sheet itself. The scrollbar's room is always kept, on both
 * sides (scroll-pane), so a page that gets shorter doesn't shift sideways
 * and the left and right spacing match; the gutter gives back that room
 * (--sbw). Phones: the page is a sheet on the chrome, top corners rounded.
 */
export const pageSheetClassName =
  "dark:bg-surface scroll-pane overscroll-contain max-md:rounded-t-dialog [--bleed:0.75rem] [--page-gutter:max(var(--bleed),calc(1.25rem-var(--sbw,0px)))] md:z-20 md:[--page-gutter:calc(2rem-var(--sbw,0px))]"

/**
 * Exactly the room left in the page sheet: viewport minus the top bar, the
 * tab row above the sheet (md up, web), any banner, the sheet's top and
 * bottom padding and, from md, its bottom margin. A page this tall never
 * scrolls itself; its panes scroll inside (calendar, notes).
 */
export const pageFillHeightClassName =
  "h-[calc(100svh-var(--app-topbar-height)-var(--app-banner-height,0px)-4.5rem)] md:h-[calc(100svh-var(--app-topbar-height)-var(--app-tabs-height,0px)-var(--app-banner-height,0px)-3.25rem)]"

/** The wrapper around the page inside the sheet (each shell adds its own
 *  bottom room for its tab bar). */
export const pageSheetContentClassName =
  "gutter-x flex flex-1 flex-col gap-5 overflow-x-clip"

/**
 * The page sheet both shells set on the chrome (`(main)` layout and the
 * client portal): white on the chrome, no shadow (its edge is the colour
 * change alone).
 */
export function PageSheet({
  mac = false,
  flush = false,
  aside,
  header,
  className,
  ...props
}: React.ComponentProps<typeof SidebarInset> & {
  /** Kretya Flow for Mac: the corner follows the window's. */
  mac?: boolean
  /** No gap to the window's top, right and bottom edges. */
  flush?: boolean
  /** A column inside the sheet, before the page (the sidebar's panel,
   *  Obvious-style): it shares the sheet's fill and corners; the page
   *  scrolls on its own beside it. */
  aside?: React.ReactNode
  /** A bar at the sheet's top, on its white (the app's tabs): the page
   *  scrolls under it. While it renders, the page's top corners are
   *  square (the bar has them). */
  header?: React.ReactNode
}) {
  const radius = cn(mac ? MAC_SHEET_RADIUS : SHEET_RADIUS, flush && FLUSH)
  const page = (
    <SidebarInset
      data-paper=""
      // Never round the Mac scroller: WebKit can retain that clip after hover.
      className={cn(
        pageSheetClassName,
        mac ? "md:rounded-none" : radius,
        // Beside the panel its left corners are square (painted ones too).
        aside && "md:rounded-l-none md:[--sheet-tl:0px] md:[--sheet-bl:0px]",
        header &&
          "md:group-has-[>[data-slot=app-tabs]]/sheet:rounded-t-none md:group-has-[>[data-slot=app-tabs]]/sheet:[--sheet-tl:0px] md:group-has-[>[data-slot=app-tabs]]/sheet:[--sheet-tr:0px]",
        className,
      )}
      {...props}
    />
  )
  return (
    <div data-slot="page-sheet" className="relative flex min-h-0 min-w-0 flex-1">
      {aside ? (
        // The sheet's fill and corners on the wrapper, so the column and
        // the page read as one sheet. No overflow clip here: WebKit
        // (Kretya Flow, Safari) offsets a rounded clip around the scrolling
        // page by the wrapper's own position, cutting the page's right and
        // bottom off and dropping repaints on hover.
        <div
          className={cn(
            // 85% white (95% over the dark chrome): the panel over it lets
            // the chrome's blur through a little (ChatGPT's panel); the
            // page paints its own white.
            "md:bg-background/85 md:dark:bg-surface/85 [:root[data-dark-chrome]:not(.dark)_&]:md:bg-background/95 flex min-h-0 min-w-0 flex-1 md:z-20",
            radius,
          )}
        >
          {aside}
          {page}
        </div>
      ) : header ? (
        // The bar and the page as one sheet: the fill and corners on the
        // wrapper (no overflow clip, as above).
        <div
          className={cn(
            "group/sheet md:bg-background md:dark:bg-surface flex min-h-0 min-w-0 flex-1 flex-col md:z-20",
            radius,
          )}
        >
          {header}
          {page}
        </div>
      ) : (
        page
      )}
    </div>
  )
}
