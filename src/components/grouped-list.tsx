"use client"

import { Collapse } from "@/components/ui/collapse"
import { HoverHighlight } from "@/components/sliding-indicator"
import { cn } from "@/lib/utils"
import { RiArrowDownSLine } from "@/shared/ui/lucide-icons"
import { AnimatePresence, m, type HTMLMotionProps } from "motion/react"
import { TRANSITION } from "@/shared/lib/motion"
import * as React from "react"

/**
 * Linear-style grouped list: full-bleed group headers ("Menunggu 3") with
 * rows underneath, no column headers. Used where a table would only show
 * status + person + dates.
 */
/** True once the list has mounted: rows added after that animate in. */
const ListMounted = React.createContext(false)
/** False for long lists: rows render as plain divs, without motion. */
const ListAnimated = React.createContext(true)

/** Above this many rows, rows render without per-row motion. */
export const ANIMATED_ROW_LIMIT = 50

/**
 * Rows of a long list (past ANIMATED_ROW_LIMIT): the browser skips laying
 * out and painting the ones off screen, keeping a 56px placeholder (then
 * their last measured size). Cheap virtualization, no dependency.
 */
export const listRowLongClassName =
  "[content-visibility:auto] [contain-intrinsic-size:auto_3.5rem]"

/**
 * Rough row count: descends through groups, fragments and AnimatePresence;
 * any other element counts as one row.
 */
function countRows(children: React.ReactNode): number {
  let total = 0
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return
    const type = child.type
    if (
      type === ListGroup ||
      type === React.Fragment ||
      type === AnimatePresence
    ) {
      total += countRows(
        (child.props as { children?: React.ReactNode }).children,
      )
    } else total += 1
  })
  return total
}

export function GroupedList({
  className,
  children,
  hover = true,
  rowCount,
  ...props
}: React.ComponentProps<"div"> & {
  /** The highlight that follows the pointer; off for read-only lists where
   *  rows don't do anything. */
  hover?: boolean
  /** How many rows the list holds, when its rows sit inside components of
   *  their own (counted from the children otherwise). */
  rowCount?: number
}) {
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])
  return (
    <div
      data-slot="grouped-list"
      className={cn("list-bleed relative flex flex-col", className)}
      {...props}
    >
      {/* One hover highlight that follows the pointer between rows. */}
      {hover && (
        <HoverHighlight
          itemSelector="[data-slot=list-row]"
          className="bg-(--row-hover)"
        />
      )}
      <ListAnimated.Provider
        value={(rowCount ?? countRows(children)) <= ANIMATED_ROW_LIMIT}
      >
        <ListMounted.Provider value={mounted}>{children}</ListMounted.Provider>
      </ListAnimated.Provider>
    </div>
  )
}

/** A group's pill header (ListGroup; summary groups add the rows' grid). */
export const listGroupHeaderClassName =
  "bg-muted dark:bg-muted/40 gutter-x focus-visible:ring-focus-ring mb-0.5 h-10 w-full rounded-row text-left text-sm outline-none focus-visible:ring-2"

export function ListGroup({
  label,
  icon,
  count,
  action,
  defaultOpen = true,
  storageKey,
  children,
}: {
  label: React.ReactNode
  icon?: React.ReactNode
  count?: React.ReactNode
  /** Right side of the header, e.g. "Setujui semua". */
  action?: React.ReactNode
  defaultOpen?: boolean
  /** Remembers open / closed on this device under this key (e.g. so a
   *  collapsed group stays collapsed after opening a row and coming back). */
  storageKey?: string
  children: React.ReactNode
}) {
  const [open, setOpenState] = React.useState(() => {
    if (!storageKey) return defaultOpen
    try {
      const saved = localStorage.getItem(storageKey)
      return saved === null ? defaultOpen : saved === "1"
    } catch {
      return defaultOpen
    }
  })
  const setOpen = (update: (open: boolean) => boolean) =>
    setOpenState((current) => {
      const next = update(current)
      if (storageKey)
        try {
          localStorage.setItem(storageKey, next ? "1" : "0")
        } catch {}
      return next
    })
  return (
    // 2px above + the header's 2px below (+ a row highlight's 2px inset)
    // = 4px everywhere: header to row, row to the next header, header to
    // header when collapsed.
    <section
      data-slot="list-group"
      data-open={open || undefined}
      className="mt-0.5 first:mt-0"
    >
      <div className={cn(listGroupHeaderClassName, "flex items-center gap-2")}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none"
        >
          <RiArrowDownSLine
            className={cn(
              "text-muted-foreground size-4 shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none",
              !open && "-rotate-90",
            )}
          />
          {icon}
          <span className="truncate font-medium">{label}</span>
          {count !== undefined && (
            <span className="text-tertiary-foreground tabular-nums">
              {count}
            </span>
          )}
        </button>
        {action}
      </div>
      {/* A group closed from the start draws its rows once opened. */}
      <Collapse open={open} lazy className="flex flex-col">
        {children}
      </Collapse>
    </section>
  )
}

/*
 * The one table style (docs/ui/table.md, live at /ui). Every list / table:
 * - rows: two heights only. min-h-12 for one line; min-h-14 (`desc`) when
 *   a description runs under the title. gutter-x sides, py-2, text-sm,
 *   gap-x-4 between columns; a hairline between rows on the text's edges
 *   (not after the last); GroupedList's sliding highlight marks the row
 *   (hover bg-(--row-hover), selected bg-(--row-selected)).
 * - column labels: the group header's pill (h-10, bg-muted, rounded-row),
 *   text-meta muted; 2px under it + the highlight's 2px inset = the
 *   same 4px as between rows. No lines.
 * - checkbox column: 24px from the checkbox to the next column.
 * - groups: ListGroup's pill header (h-10, bg-muted, rounded-row); 4px to
 *   its first row, from its last row to the next header, and between
 *   collapsed headers.
 */

// Hover is GroupedList's sliding highlight; rows stay positioned so they
// paint above it.
// Rows 48px (56px with a description), a hairline between them, on the text's edges (none after the last row).
export const listRowClassName =
  "group/row gutter-x relative flex min-h-12 items-center gap-3 py-2 text-sm after:bg-border/70 after:pointer-events-none after:absolute after:right-(--page-gutter) after:bottom-0 after:left-(--page-gutter) after:h-px last:after:hidden"

/** The taller row: a description under the title (ListRow `desc`). */
export const listRowDescClassName = "min-h-14"

/** The column labels above a list's rows (add the rows' grid template):
 *  the same pill as a group header, no line under it. */
export const listHeaderClassName =
  "bg-muted dark:bg-muted/40 gutter-x text-muted-foreground mb-0.5 h-10 rounded-row text-meta"

/** Column labels above a list; `grid` is the template its rows use. */
export function ListHeader({
  grid,
  className,
  ...props
}: React.ComponentProps<"div"> & { grid?: string }) {
  return (
    <div
      data-slot="list-header"
      className={cn(grid, listHeaderClassName, className)}
      {...props}
    />
  )
}

/**
 * A list row. Rows added after the list mounted fade and settle in; inside
 * an `AnimatePresence`, a removed row fades and its height folds away, so
 * the rows below close the gap instead of jumping. In a long list rows are
 * plain divs the browser skips while off screen (listRowLongClassName).
 */
export function ListRow({
  className: extra,
  desc = false,
  ...props
}: React.ComponentProps<"div"> & {
  /** A description line under the title: the taller row. */
  desc?: boolean
}) {
  const enter = React.useContext(ListMounted)
  const animated = React.useContext(ListAnimated)
  const className = cn(desc && listRowDescClassName, extra)
  if (!animated)
    return (
      <div
        data-slot="list-row"
        className={cn(listRowClassName, listRowLongClassName, className)}
        {...props}
      />
    )
  return (
    <m.div
      data-slot="list-row"
      initial={enter ? { opacity: 0, y: -4 } : false}
      animate={{ opacity: 1, y: 0 }}
      exit={{
        opacity: 0,
        height: 0,
        minHeight: 0,
        paddingTop: 0,
        paddingBottom: 0,
        overflow: "hidden",
        transition: TRANSITION,
      }}
      transition={TRANSITION}
      className={cn(listRowClassName, className)}
      {...(props as HTMLMotionProps<"div">)}
    />
  )
}

export const listChipClassName =
  "bg-muted text-muted-foreground inline-flex h-6 shrink-0 items-center gap-1.5 rounded-chip px-2 text-meta whitespace-nowrap"

/** Small borderless chip for row metadata (type, dates, notes). */
export function ListChip({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="list-chip"
      className={cn(listChipClassName, className)}
      {...props}
    />
  )
}

/** Actions that appear on row hover (and stay while focused). */
export function ListRowActions({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100",
        className,
      )}
      {...props}
    />
  )
}
