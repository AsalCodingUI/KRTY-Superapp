"use client"

import { ConfirmDialog } from "@/components/confirm-dialog"
import { EmptyState } from "@/components/empty-state"
import { GroupedList, listRowClassName } from "@/components/grouped-list"
import { PageHeader } from "@/components/page-header"
import { ProjectAvatar } from "@/components/project-avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { useUserProfile } from "@/shared/hooks/useUserProfile"
import { useT } from "@/shared/i18n/client"
import {
  RiAddLine,
  RiDeleteBinLine,
  RiFileCopyLine,
  RiInboxLine,
  RiDraggable,
  RiPencilLine,
} from "@/shared/ui/lucide-icons"
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { PrefetchLink } from "@/components/prefetch-link"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { closeLead, inApp } from "../lib/desktop"
import {
  hostOf,
  isPinned,
  normalizeUrl,
  setPinned,
  useLeadSites,
  useLeadWriter,
  usePinnedChoices,
  type LeadSite,
} from "../model/data"
import { leadHref } from "./lead-tree"

/** Editing a site, adding one, or adding a copy of one (another account
 *  on it: the copy gets its own sign-in, see LeadSite.separate). */
type Editing = { site: LeadSite | null; copyOf?: LeadSite } | null

/**
 * Leads → Kelola situs: the signed-in person's own list of sites (each PM
 * and stakeholder has theirs), in the panel's order: add, edit, remove.
 */
export function LeadsPage() {
  const t = useT("leads")
  const tc = useT("common")
  const { isImpersonating } = useUserProfile()
  const { data: sites = [], isLoading, isError } = useLeadSites()
  const writer = useLeadWriter()
  const [editing, setEditing] = useState<Editing>(null)
  const [removing, setRemoving] = useState<LeadSite | null>(null)
  const choices = usePinnedChoices()
  // "Selalu aktif" is Kretya Flow's (which sites it keeps loaded).
  // (after mount: the server's render has no app).
  const [desktop, setDesktop] = useState(false)
  useEffect(() => setDesktop(inApp()), [])
  // Viewing as someone: their list, read-only.
  const readOnly = Boolean(isImpersonating)

  // The built-in defaults (no table yet) can't be changed.
  const builtIn = sites.some((s) => s.builtIn)
  const canEdit = (site: LeadSite) => !readOnly && !site.builtIn
  // The panel's order, by dragging a row's handle (this person's own).
  const canReorder = !readOnly && !builtIn && sites.length > 1
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = sites.findIndex((s) => s.id === active.id)
    const to = sites.findIndex((s) => s.id === over.id)
    if (from < 0 || to < 0) return
    writer
      .reorder(arrayMove(sites, from, to).map((s) => s.id))
      .catch(() => toast.error(t("saveFailed")))
  }

  const act = async (op: Promise<unknown>) => {
    try {
      await op
    } catch {
      toast.error(t("saveFailed"))
    }
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title={t("manage")}
        actions={
          !readOnly &&
          !builtIn && (
            <Button onClick={() => setEditing({ site: null })}>
              <RiAddLine data-icon="inline-start" />
              {t("addSite")}
            </Button>
          )
        }
      />
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner className="size-6" />
        </div>
      ) : isError ? (
        <EmptyState
          icon={<RiInboxLine className="size-5" />}
          title={t("loadFailed")}
        />
      ) : sites.length === 0 ? (
        <EmptyState
          icon={<RiInboxLine className="size-5" />}
          title={t("empty")}
          description={t("emptyDesc")}
        />
      ) : (
        <>
          {(builtIn || desktop) && (
            <div className="text-muted-foreground text-meta mb-4 flex flex-col gap-1">
              {builtIn && <p>{t("builtInNote")}</p>}
              {desktop && <p>{t("alwaysOnHint")}</p>}
            </div>
          )}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
          >
            <SortableContext
              items={sites.map((s) => s.id)}
              strategy={verticalListSortingStrategy}
            >
              <GroupedList className="text-sm">
                {sites.map((site) => (
                  <SortableSite
                    key={site.id}
                    id={site.id}
                    canMove={canReorder}
                    dragLabel={t("dragHandle")}
                  >
                    <ProjectAvatar
                      id={site.id}
                      name={site.name}
                      className="size-6"
                    />
                    <PrefetchLink
                      href={leadHref(site.id)}
                      className="flex min-w-0 flex-1 flex-col"
                    >
                      <span className="truncate">{site.name}</span>
                      <span className="text-muted-foreground text-meta flex min-w-0 items-center gap-1.5">
                        <span className="truncate">{hostOf(site.url)}</span>
                        {/* Another account on a site already listed: its own
                        sign-in in the Mac app (macOS 14+). */}
                        {site.separate && (
                          <Badge variant="secondary" title={t("separateHint")}>
                            {t("separate")}
                          </Badge>
                        )}
                      </span>
                    </PrefetchLink>
                    {desktop && (
                      <label className="text-muted-foreground text-meta flex shrink-0 cursor-pointer items-center gap-2.5">
                        <span>{t("alwaysOn")}</span>
                        <Switch
                          aria-label={t("alwaysOnFor", { name: site.name })}
                          checked={isPinned(site, choices)}
                          onCheckedChange={(on) => setPinned(site.id, on)}
                        />
                      </label>
                    )}
                    <div className="flex shrink-0 items-center gap-0.5">
                      {canEdit(site) && (
                        <>
                          <RowAction
                            label={t("rename")}
                            onClick={() => setEditing({ site })}
                          >
                            <RiPencilLine />
                          </RowAction>
                          <RowAction
                            label={t("duplicate")}
                            onClick={() =>
                              setEditing({ site: null, copyOf: site })
                            }
                          >
                            <RiFileCopyLine />
                          </RowAction>
                          <RowAction
                            label={t("remove")}
                            destructive
                            onClick={() => setRemoving(site)}
                          >
                            <RiDeleteBinLine />
                          </RowAction>
                        </>
                      )}
                    </div>
                  </SortableSite>
                ))}
              </GroupedList>
            </SortableContext>
          </DndContext>
        </>
      )}

      <SiteDialog
        editing={editing}
        onClose={() => setEditing(null)}
        onSave={async ({ name, url }) => {
          const site = editing?.site
          if (site) {
            await writer.update(site.id, name, url)
            // A new address: the open view reloads it next time.
            if (url !== site.url) void closeLead(site.id)
          } else
            await writer.add(
              name,
              url,
              Math.max(0, ...sites.map((s) => s.position)) + 1,
            )
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("removeTitle", { name: removing?.name ?? "" })}
        description={t("removeDesc")}
        confirmText={t("remove")}
        cancelText={tc("cancel")}
        variant="destructive"
        onConfirm={() => {
          if (!removing) return
          const id = removing.id
          setRemoving(null)
          void act(writer.remove(id).then(() => closeLead(id)))
        }}
      />
    </div>
  )
}

function RowAction({
  label,
  destructive,
  onClick,
  children,
}: {
  label: string
  destructive?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            onClick={onClick}
            className={cn(
              "text-muted-foreground",
              destructive
                ? "hover:text-destructive-ink"
                : "hover:text-foreground",
            )}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Add a site (name + https address), or edit one. */
function SiteDialog({
  editing,
  onClose,
  onSave,
}: {
  editing: Editing
  onClose: () => void
  onSave: (value: { name: string; url: string }) => Promise<void>
}) {
  return (
    <Dialog open={editing !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {editing && (
          <SiteForm
            key={editing.site?.id ?? editing.copyOf?.id ?? "new"}
            site={editing.site}
            copyOf={editing.copyOf}
            onClose={onClose}
            onSave={onSave}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function SiteForm({
  site,
  copyOf,
  onClose,
  onSave,
}: {
  site: LeadSite | null
  copyOf?: LeadSite
  onClose: () => void
  onSave: (value: { name: string; url: string }) => Promise<void>
}) {
  const t = useT("leads")
  const tc = useT("common")
  const [name, setName] = useState(
    site?.name ?? (copyOf ? `${copyOf.name} 2` : ""),
  )
  const [url, setUrl] = useState(site?.url ?? copyOf?.url ?? "")
  const [saving, setSaving] = useState(false)
  const [urlError, setUrlError] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const normalized = normalizeUrl(url)
    if (!normalized) return setUrlError(true)
    setSaving(true)
    try {
      await onSave({ name, url: normalized })
      onClose()
    } catch {
      toast.error(t("saveFailed"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {site ? t("rename") : copyOf ? t("duplicate") : t("addSite")}
        </DialogTitle>
        {copyOf && <DialogDescription>{t("duplicateDesc")}</DialogDescription>}
      </DialogHeader>
      <form
        id="lead-site-form"
        onSubmit={submit}
        className="flex flex-col gap-4"
      >
        <div className="gap-field flex flex-col">
          <Label htmlFor="lead-name">{t("name")}</Label>
          <Input
            id="lead-name"
            required
            autoFocus
            maxLength={60}
            value={name}
            placeholder={t("namePlaceholder")}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="gap-field flex flex-col">
          <Label htmlFor="lead-url">{t("url")}</Label>
          <Input
            id="lead-url"
            required
            inputMode="url"
            value={url}
            aria-invalid={urlError || undefined}
            placeholder={t("urlPlaceholder")}
            onChange={(e) => {
              setUrl(e.target.value)
              setUrlError(false)
            }}
          />
          {urlError && (
            <p className="text-destructive-ink text-meta">{t("urlInvalid")}</p>
          )}
        </div>
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {tc("cancel")}
        </Button>
        <Button type="submit" form="lead-site-form" disabled={saving}>
          {saving && <Spinner data-icon="inline-start" />}
          {t("save")}
        </Button>
      </DialogFooter>
    </>
  )
}

/** A site's row; with a handle on the left to drag it up or down. */
function SortableSite({
  id,
  canMove,
  dragLabel,
  children,
}: {
  id: string
  canMove: boolean
  dragLabel: string
  children: React.ReactNode
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !canMove })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-slot="list-row"
      className={cn(
        listRowClassName,
        "group/site min-h-14",
        isDragging && "bg-card shadow-sheet rounded-row z-10",
      )}
    >
      {canMove && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={dragLabel}
          title={dragLabel}
          className="text-muted-foreground hover:text-foreground -mr-1 -ml-1 flex h-8 w-5 shrink-0 cursor-grab touch-none items-center justify-center opacity-0 group-hover/site:opacity-100 focus-visible:opacity-100 active:cursor-grabbing pointer-coarse:opacity-100"
        >
          <RiDraggable className="size-4" />
        </button>
      )}
      {children}
    </div>
  )
}
