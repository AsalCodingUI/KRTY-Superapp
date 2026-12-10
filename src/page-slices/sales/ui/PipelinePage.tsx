"use client"

import { BoardCard } from "@/components/board-card"
import { Badge } from "@/components/ui/badge"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { money } from "@/entities/finance/lib/money"
import { useDragTilt } from "@/page-slices/projects/ui/useDragTilt"
import { useDateLocale, useT } from "@/shared/i18n/client"
import { EASE_OUT_CSS, webkitStill } from "@/shared/lib/motion"
import { RiAddLine } from "@/shared/ui/lucide-icons"
import { TriangleAlert } from "@/components/icons"
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  defaultDropAnimationSideEffects,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DropAnimation,
} from "@dnd-kit/core"
import { format, isBefore, parseISO, startOfDay } from "date-fns"
import { memo, useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import {
  DEAL_STAGES,
  SOURCE_LABEL,
  STAGE_LABEL,
  useDealWriter,
  useDeals,
  type Deal,
  type DealStage,
  SOURCE_BADGE,
} from "../model/data"
import { DealFormDialog } from "./DealFormDialog"
import { DealSheet } from "./DealSheet"
import { StageDot } from "./StageDot"

/**
 * Sales → Pipeline: every deal on a board by stage (Prospek → Dihubungi →
 * Dibalas → Deal). Most moves happen on their own (a sent job or pitch →
 * Dihubungi, a replied pitch → Dibalas), so a person mostly marks the
 * outcome. Gagal stays off the board until asked for. Drag a card to move
 * it; click it to open it (DealSheet), and edit from there.
 */
export function PipelinePage() {
  const t = useT("sales")
  const { data: deals = [], isLoading } = useDeals()
  const writer = useDealWriter(() => toast.error(t("errSave")))
  // null: closed; "new": add; otherwise the deal being edited.
  const [form, setForm] = useState<Deal | "new" | null>(null)
  // The deal open in the side panel (by id, so it follows the board).
  const [openId, setOpenId] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [showLost, setShowLost] = useState(false)
  // A click opens the deal; only a 6px+ drag moves it.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  )
  const byStage = useMemo(() => {
    const groups = Object.fromEntries(
      DEAL_STAGES.map((s) => [s, [] as Deal[]]),
    ) as Record<DealStage, Deal[]>
    for (const deal of deals) groups[deal.stage]?.push(deal)
    return groups
  }, [deals])
  const active = deals.find((d) => d.id === activeId) ?? null
  const opened = deals.find((d) => d.id === openId) ?? null
  const open = useCallback((deal: Deal) => setOpenId(deal.id), [])
  const columns = showLost ? DEAL_STAGES : BOARD_STAGES

  const onDragEnd = (event: DragEndEvent) => {
    setActiveId(null)
    const deal = deals.find((d) => d.id === event.active.id)
    const stage = event.over?.id as DealStage | undefined
    if (deal && stage && deal.stage !== stage)
      writer.move.mutate({ id: deal.id, stage })
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title={t("pipelineTitle")}
        actions={
          <>
            <Button
              variant={showLost ? "secondary" : "ghost"}
              aria-pressed={showLost}
              onClick={() => setShowLost((v) => !v)}
            >
              {t("stageLost")}
              <span className="text-muted-foreground tabular-nums">
                {byStage.lost.length}
              </span>
            </Button>
            <Button onClick={() => setForm("new")}>
              <RiAddLine data-icon="inline-start" />
              {t("newDeal")}
            </Button>
          </>
        }
      />
      {isLoading ? (
        <div className="flex gap-3 overflow-hidden">
          {columns.map((s) => (
            <Skeleton
              key={s}
              className="rounded-popover h-64 min-w-60 flex-1"
            />
          ))}
        </div>
      ) : (
        // Empty columns too: the stages show where deals will go.
        <DndContext
          sensors={sensors}
          onDragStart={(e) => setActiveId(String(e.active.id))}
          onDragEnd={onDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <div className="flex gap-3 overflow-x-auto pb-2">
            {columns.map((stage) => (
              <Column
                key={stage}
                stage={stage}
                deals={byStage[stage]}
                onOpen={open}
              />
            ))}
          </div>
          <DragOverlay dropAnimation={webkitStill() ? null : DROP_ANIMATION}>
            {active ? <LiftedCard deal={active} /> : null}
          </DragOverlay>
        </DndContext>
      )}
      <DealSheet
        deal={opened}
        onOpenChange={(isOpen) => !isOpen && setOpenId(null)}
        onEdit={setForm}
      />
      <DealFormDialog
        deal={form === "new" ? null : form}
        open={form !== null}
        onOpenChange={(open) => !open && setForm(null)}
        writer={writer}
      />
    </div>
  )
}

/** The board's columns; Gagal joins them on request. */
const BOARD_STAGES = DEAL_STAGES.filter((s) => s !== "lost")

const DROP_ANIMATION: DropAnimation = {
  duration: 200,
  easing: EASE_OUT_CSS,
  sideEffects: defaultDropAnimationSideEffects({
    styles: { active: { opacity: "0.4" } },
  }),
}

const Column = memo(function Column({
  stage,
  deals,
  onOpen,
}: {
  stage: DealStage
  deals: Deal[]
  onOpen: (deal: Deal) => void
}) {
  const t = useT("sales")
  const { setNodeRef, isOver } = useDroppable({ id: stage })
  return (
    <section
      ref={setNodeRef}
      className={cn(
        // Border inside the box so the scroll container never clips it.
        "nest-rounded-popover nest-p-2 flex min-h-64 min-w-60 flex-1 flex-col gap-2 border border-dashed border-transparent transition-colors",
        isOver && "border-field-border bg-muted",
      )}
    >
      <header className="flex items-center gap-2 px-1.5 pt-0.5 pb-1 text-sm">
        <StageDot stage={stage} />
        <span className="text-foreground">{t(STAGE_LABEL[stage])}</span>
        <span className="text-muted-foreground tabular-nums">
          {deals.length}
        </span>
      </header>
      <div className="flex flex-col gap-2">
        {deals.map((deal) => (
          <DraggableCard key={deal.id} deal={deal} onOpen={onOpen} />
        ))}
        {deals.length === 0 && (
          <p className="text-muted-foreground px-1.5 py-4 text-center text-sm">
            {isOver ? t("dropHere") : t("emptyColumn")}
          </p>
        )}
      </div>
    </section>
  )
})

const DraggableCard = memo(function DraggableCard({
  deal,
  onOpen,
}: {
  deal: Deal
  onOpen: (deal: Deal) => void
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: deal.id,
  })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn(
        "group/card rounded-nested relative cursor-grab transition-opacity duration-200 outline-none active:cursor-grabbing",
        isDragging && "opacity-40",
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(deal)}
        className="focus-visible:ring-focus-ring rounded-nested block w-full text-left focus-visible:ring-2"
      >
        <DealCard deal={deal} draggable />
      </button>
    </div>
  )
})

/** Meta line (source · follow-up), title, then company and value. */
function DealCard({
  deal,
  draggable,
  lifted,
}: {
  deal: Deal
  draggable?: boolean
  lifted?: boolean
}) {
  const t = useT("sales")
  const dateLocale = useDateLocale()
  // An outreach deal is titled with its company: say it once.
  const company = deal.company !== deal.title ? deal.company : null
  const due =
    deal.next_step_at &&
    deal.stage !== "won" &&
    deal.stage !== "lost" &&
    isBefore(parseISO(deal.next_step_at), startOfDay(new Date()))
  const followUp =
    deal.next_step_at &&
    t("followUp", {
      date: format(parseISO(deal.next_step_at), "d MMM", {
        locale: dateLocale,
      }),
    })
  return (
    <BoardCard draggable={draggable} lifted={lifted}>
      {/* Where it came from as a badge (Outreach, Dribbble…), then when
          to follow up. */}
      <div className="text-muted-foreground flex items-center gap-2 text-xs tabular-nums">
        <Badge variant={SOURCE_BADGE[deal.source]} className="shrink-0">
          {t(SOURCE_LABEL[deal.source])}
        </Badge>
        <span className="ml-auto truncate">{followUp}</span>
        {due && (
          <TriangleAlert
            aria-label={t("followUpDue")}
            className="text-warning size-3.5 shrink-0"
          />
        )}
      </div>
      <p className="text-foreground line-clamp-2">{deal.title}</p>
      {(company || deal.value != null) && (
        <div className="text-muted-foreground flex items-center gap-2 text-xs">
          <span className="truncate">{company}</span>
          {deal.value != null && (
            <span className="text-foreground ml-auto shrink-0 tabular-nums">
              {money(deal.value, deal.currency)}
            </span>
          )}
        </div>
      )}
    </BoardCard>
  )
}

/** The card under the pointer: a little bigger, leaning into the move. */
function LiftedCard({ deal }: { deal: Deal }) {
  const tilt = useDragTilt()
  const [lifted, setLifted] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setLifted(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <div
      className="cursor-grabbing transition-transform duration-200 ease-out will-change-transform [--nest-p:calc(var(--spacing)*2)] [--nest-r:var(--radius-2xl)] motion-reduce:transition-none"
      style={{ transform: `rotate(${tilt}deg) scale(${lifted ? 1.03 : 1})` }}
    >
      <DealCard deal={deal} lifted />
    </div>
  )
}
