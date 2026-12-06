"use client"

import { AnimatePresence, m } from "motion/react"
import { DURATION, TRANSITION } from "@/shared/lib/motion"
import * as React from "react"
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type RowSelectionState,
} from "@tanstack/react-table"
import { FileText as FileTextIcon } from "@/components/icons"

import { EmptyState } from "@/components/empty-state"
import { TableSection } from "@/components/table-section"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { HoverHighlight, RowHighlights } from "@/components/sliding-indicator"
import { cn } from "@/lib/utils"
import { useT } from "@/shared/i18n/client"

import { DataTableBulkEditor } from "./data-table-bulk-editor"
import { DataTableFilterbar } from "./data-table-filterbar"
import { DataTablePagination } from "./data-table-pagination"

const MotionTableRow = m.create(TableRow)

/** Above this many rows, rows render without per-row motion. */
const ANIMATED_ROW_LIMIT = 50

const ROW_MOTION = {
  initial: { opacity: 0, y: -4 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, transition: { duration: DURATION.fast } },
  transition: TRANSITION,
} as const

/**
 * DataTable with built-in pagination, filtering, sorting, and bulk actions.
 * Powered by TanStack Table, rendered with shadcn `Table`.
 *
 * @example
 * ```tsx
 * <DataTable columns={columns} data={data} />
 *
 * <DataTable
 *   columns={columns}
 *   data={data}
 *   onCreate={() => setDialogOpen(true)}
 *   onEdit={(row) => handleEdit(row)}
 *   onDelete={async (ids) => await deleteRows(ids)}
 * />
 *
 * <DataTable columns={columns} data={data} manualPagination
 *   pageCount={totalPages} pageIndex={currentPage} onPageChange={setCurrentPage} />
 *
 * <DataTable columns={columns} data={data} showTableWrapper
 *   tableTitle="Users" tableDescription="Manage your team members" />
 * ```
 */
export interface DataTableProps<TData> {
  columns: ColumnDef<TData>[]
  data: TData[]
  onCreate?: () => void
  onEdit?: (item: TData) => void
  onDelete?: (ids: string[] | number[]) => Promise<void>
  onBulkApprove?: (ids: string[] | number[]) => Promise<void>
  onBulkReject?: (ids: string[] | number[]) => Promise<void>
  showExport?: boolean
  showViewOptions?: boolean
  actionLabel?: string
  enableSelection?: boolean
  enableHover?: boolean
  manualPagination?: boolean
  pageCount?: number
  pageIndex?: number
  onPageChange?: (pageIndex: number) => void
  searchKey?: string
  showPagination?: boolean
  showFilterbar?: boolean
  /** Accepted for API compatibility (the table is always borderless). */
  noBorder?: boolean
  // TableSection wrapper props
  showTableWrapper?: boolean
  tableTitle?: string
  tableDescription?: string
  tableActions?: React.ReactNode
  /**
   * Wraps each body row, e.g. in a <ContextTarget> for its right-click
   * menu (the row element must keep passing its props to the <tr>).
   */
  wrapRow?: (
    item: TData,
    row: React.ReactElement<Record<string, unknown>>,
  ) => React.ReactElement
}

export function DataTable<TData>({
  columns,
  data,
  onCreate,
  onEdit,
  onDelete,
  onBulkApprove,
  onBulkReject,
  showExport,
  showViewOptions = false,
  actionLabel,
  enableSelection = true,
  enableHover = true,
  manualPagination = false,
  pageCount,
  pageIndex,
  onPageChange,
  searchKey,
  showPagination = true,
  showFilterbar = true,
  showTableWrapper = false,
  tableTitle,
  tableDescription,
  tableActions,
  defaultPageSize = 20,
  wrapRow,
}: DataTableProps<TData> & { defaultPageSize?: number }) {
  const t = useT("shell")
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({})
  const [internalPagination, setInternalPagination] =
    React.useState<PaginationState>({
      pageIndex: 0,
      pageSize: defaultPageSize,
    })

  const paginationState: PaginationState = manualPagination
    ? { pageIndex: pageIndex ?? 0, pageSize: defaultPageSize }
    : internalPagination

  const table = useReactTable({
    data,
    columns,
    state: {
      rowSelection,
      pagination: paginationState,
    },
    pageCount: manualPagination ? pageCount : undefined,
    manualPagination,
    onPaginationChange: manualPagination
      ? (updater) => {
          const next =
            typeof updater === "function" ? updater(paginationState) : updater
          onPageChange?.(next.pageIndex)
        }
      : setInternalPagination,
    initialState: { pagination: { pageIndex: 0, pageSize: defaultPageSize } },
    enableRowSelection: enableSelection,
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: (row) => (row as { id: string | number }).id.toString(),
  })

  const rows = table.getRowModel().rows
  const { columnFilters, globalFilter, sorting } = table.getState()
  const rowsKey = React.useMemo(
    () =>
      `${paginationState.pageIndex}:${JSON.stringify(columnFilters)}:${String(
        globalFilter ?? "",
      )}:${JSON.stringify(sorting)}`,
    [paginationState.pageIndex, columnFilters, globalFilter, sorting],
  )
  const animateRows = rows.length <= ANIMATED_ROW_LIMIT

  type Row = (typeof rows)[number]
  const rowProps = (row: Row) => ({
    "data-state": row.getIsSelected() ? "selected" : undefined,
    onClick: enableSelection
      ? () => row.toggleSelected(!row.getIsSelected())
      : undefined,
    className: cn(
      // Selected rows get RowHighlights (below): the hover highlight's
      // rounded box, so nothing is painted on the cells themselves. A
      // light hairline between rows (half the border tone: the collapsed
      // table paints it darker than a box's; TableBody drops the last).
      "group border-border/50 border-b select-none hover:bg-transparent data-[state=selected]:bg-transparent",
      enableSelection ? "cursor-pointer" : "cursor-default",
    ),
  })
  const withRow = (
    row: Row,
    el: React.ReactElement<Record<string, unknown>>,
  ) =>
    wrapRow ? (
      <React.Fragment key={row.id}>{wrapRow(row.original, el)}</React.Fragment>
    ) : (
      el
    )
  const rowCells = (row: Row) =>
    row.getVisibleCells().map((cell) => {
      const isSelectionColumn = cell.column.id === "select"
      if (isSelectionColumn && !enableSelection) return null
      return (
        <TableCell
          key={cell.id}
          className={cn(
            "relative h-14 px-2 py-1 text-sm whitespace-nowrap",
            isSelectionColumn && "w-px pr-4 pl-2 leading-none",
            cell.column.columnDef.meta?.className,
          )}
        >
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </TableCell>
      )
    })
  const hasBulkActions =
    enableSelection &&
    Boolean(onDelete || onBulkApprove || onBulkReject || onEdit)

  const tableContent = (
    <div className={showFilterbar ? "space-y-4" : ""}>
      {showFilterbar && (
        <div className="mb-4">
          <DataTableFilterbar
            table={table}
            onCreate={onCreate}
            showExport={showExport}
            showViewOptions={showViewOptions}
            actionLabel={actionLabel}
            searchKey={searchKey}
          />
        </div>
      )}

      <div
        className="relative"
        role="region"
        aria-label={t("dataTableLabel")}
        tabIndex={0}
      >
        {/* Row hover: one highlight that follows the pointer (rows only,
            not the empty state). */}
        <RowHighlights
          itemSelector="tbody > tr[data-state=selected]"
          className="bg-(--row-selected)"
        />
        {enableHover && (
          <HoverHighlight
            itemSelector="tbody > tr[data-slot=table-row]:not(:has(> td[colspan]))"
            className="bg-(--row-hover)"
          />
        )}
        <Table className="min-w-full">
          {/* Column labels on the pill band (as every list's header), no
              line under them. */}
          <TableHeader className="[&_tr]:border-b-0">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow
                key={headerGroup.id}
                className="border-b-0 hover:bg-transparent"
              >
                {headerGroup.headers.map((header) => {
                  const isSelectionColumn = header.column.id === "select"
                  if (isSelectionColumn && !enableSelection) return null
                  return (
                    <TableHead
                      key={header.id}
                      className={cn(
                        "bg-muted dark:bg-muted/40 text-muted-foreground text-meta h-10 px-2 font-normal whitespace-nowrap first:rounded-l-row last:rounded-r-row",
                        isSelectionColumn && "w-px pr-4 pl-2 leading-none",
                        header.column.columnDef.meta?.className,
                      )}
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          {/* A 2px spacer row before the first row (+ its highlight's 2px
              inset) = the 4px between rows, as in the lists. */}
          <TableBody className="before:table-row before:h-0.5">
            {rows.length ? (
              // Added/removed rows fade (approve, delete). Paging, sorting and
              // filtering re-key the group so they swap without animating.
              // Long lists skip per-row motion.
              animateRows ? (
                <AnimatePresence initial={false} key={rowsKey}>
                  {rows.map((row) =>
                    withRow(
                      row,
                      <MotionTableRow
                        key={row.id}
                        {...ROW_MOTION}
                        {...rowProps(row)}
                      >
                        {rowCells(row)}
                      </MotionTableRow>,
                    ),
                  )}
                </AnimatePresence>
              ) : (
                rows.map((row) =>
                  withRow(
                    row,
                    <TableRow key={row.id} {...rowProps(row)}>
                      {rowCells(row)}
                    </TableRow>,
                  ),
                )
              )
            ) : (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columns.length} className="p-6">
                  <EmptyState
                    title={t("noData")}
                    icon={<FileTextIcon className="size-5" />}
                    placement="inner"
                  />
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        {hasBulkActions && (
          <DataTableBulkEditor
            table={table}
            rowSelection={rowSelection}
            onEdit={onEdit}
            onDelete={onDelete}
            onApprove={onBulkApprove}
            onReject={onBulkReject}
          />
        )}
      </div>

      {showPagination && (
        <div className={showTableWrapper ? "px-4" : ""}>
          <DataTablePagination table={table} />
        </div>
      )}
    </div>
  )

  if (showTableWrapper) {
    return (
      <TableSection
        title={tableTitle}
        description={tableDescription}
        actions={tableActions}
      >
        {tableContent}
      </TableSection>
    )
  }

  return tableContent
}
