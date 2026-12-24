"use client"

import {
  saveBrief,
  setKpiBoard,
} from "@/app/(main)/performance/actions/kpi-internal-actions"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  OUTPUT_LABELS,
  OUTPUT_TYPES,
  type OutputType,
} from "@/entities/performance/lib/kpi-internal"
import { RUBRIC_PASS, shiftDay } from "@/entities/performance/lib/kpi-monthly"
import { useKpiFormat } from "@/page-slices/performance/ui/kpi/monthly/format"
import { RubricChip } from "@/page-slices/performance/ui/kpi/monthly/RubricChip"
import { useT } from "@/shared/i18n/client"
import type { Database } from "@/shared/types/database.types"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import * as React from "react"
import { toast } from "sonner"
import { supabase, useInvalidate, useViewer, type TaskRow } from "./data"
import { isKpiCard, KPI_BOARD_KEY, useKpiBoardId } from "./task-data"

const BriefScoreDialog = dynamic(
  () =>
    import("@/page-slices/performance/ui/kpi/monthly/BriefScoreDialog").then(
      (m) => m.BriefScoreDialog,
    ),
  { loading: () => null },
)

type BriefRow = Database["public"]["Tables"]["kpi_briefs"]["Row"]

const UNSET = "unset"

/**
 * What the KPI keeps for a card on the KPI board: the kind of work (which
 * makes it a brief), where it comes from, the deadline that counts and the
 * rubric. Stakeholders fill
 * it in; whoever is on the card reads it; nothing on other tasks.
 */
export function KpiBrief({ task }: { task: TaskRow }) {
  const t = useT("kpi")
  const f = useKpiFormat()
  const { isAdmin } = useViewer()
  const boardId = useKpiBoardId()
  const queryClient = useQueryClient()
  const [form, setForm] = React.useState({ open: false, key: 0 })
  const card = isKpiCard(task, boardId)
  const { data: brief } = useQuery({
    // Moving the card, its date and its people change the row.
    queryKey: [
      "kpi-brief",
      task.id,
      task.status,
      task.due_date,
      task.assignee_ids.join(),
    ],
    enabled: card,
    placeholderData: (previous) =>
      previous?.task_id === task.id ? previous : undefined,
    queryFn: async () => {
      const { data, error } = await supabase()
        .from("kpi_briefs")
        .select("*")
        .eq("task_id", task.id)
        .maybeSingle()
      if (error) throw error
      return data as BriefRow | null
    },
  })
  if (!card || !brief) return null

  const refresh = () =>
    Promise.all(
      [
        "kpi-brief",
        "kpi-brief-cards",
        "kpi-internal",
        "kpi-monthly",
        "kpi-work",
      ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    )
  const save = async (patch: Parameters<typeof saveBrief>[1]) => {
    const result = await saveBrief(task.id, patch).catch(() => ({
      success: false,
      error: t("errSave"),
    }))
    if (!result.success) toast.error(result.error ?? t("errSave"))
    await refresh()
  }

  const average = brief.average === null ? null : Number(brief.average)
  const deadline = brief.due_on && shiftDay(brief.due_on, brief.paused_days)
  const inReview = task.status === "review" || task.status === "done"
  const source =
    brief.from_client === null ? UNSET : brief.from_client ? "client" : "own"
  const sourceLabel = {
    [UNSET]: t("sourceUnset"),
    client: t("sourceClient"),
    own: t("sourceOwn"),
  }
  const typeLabel = (v: string) =>
    v === UNSET ? t("otherTask") : t(OUTPUT_LABELS[v as OutputType])

  return (
    <section
      aria-label={t("briefKpi")}
      className="border-border text-meta flex flex-col gap-2 border-t pt-4"
    >
      <dl className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 [&_dd]:min-w-0">
        <dt className="text-muted-foreground">{t("briefType")}</dt>
        <dd>
          {isAdmin ? (
            <Select
              value={brief.output_type ?? UNSET}
              onValueChange={(v) =>
                v &&
                save({ output_type: v === UNSET ? null : (v as OutputType) })
              }
            >
              <SelectTrigger
                size="sm"
                variant="ghost"
                className="w-full"
                aria-label={t("briefType")}
              >
                <SelectValue>{(v: string) => typeLabel(v)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNSET}>{t("otherTask")}</SelectItem>
                {OUTPUT_TYPES.map((o) => (
                  <SelectItem key={o} value={o}>
                    {t(OUTPUT_LABELS[o])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <span className="flex h-7 items-center px-2.5">
              {typeLabel(brief.output_type ?? UNSET)}
            </span>
          )}
        </dd>

        {/* Another task has no source to give, unless it was a brief. */}
        {(brief.output_type !== null || brief.from_client !== null) && (
          <>
            <dt className="text-muted-foreground">{t("briefSource")}</dt>
            <dd>
              {isAdmin ? (
                <Select
                  value={source}
                  onValueChange={(v) =>
                    v &&
                    save({ from_client: v === UNSET ? null : v === "client" })
                  }
                >
                  <SelectTrigger
                    size="sm"
                    variant="ghost"
                    className="w-full"
                    aria-label={t("briefSource")}
                  >
                    <SelectValue>
                      {(v: keyof typeof sourceLabel) => sourceLabel[v]}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(sourceLabel).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="flex h-7 items-center px-2.5">
                  {sourceLabel[source]}
                </span>
              )}
            </dd>
          </>
        )}

        {brief.from_client && (
          <>
            <dt>
              <Label
                htmlFor="brief-permission"
                className="text-muted-foreground text-meta font-normal"
              >
                {t("briefPermission")}
              </Label>
            </dt>
            <dd className="flex h-7 items-center gap-2 px-2.5">
              <Switch
                id="brief-permission"
                size="sm"
                checked={brief.client_permission}
                disabled={!isAdmin}
                onCheckedChange={(on) => save({ client_permission: on })}
              />
              <span
                className={
                  brief.client_permission
                    ? "text-foreground"
                    : "text-warning-ink"
                }
              >
                {t(brief.client_permission ? "permissionYes" : "permissionNo")}
              </span>
            </dd>
          </>
        )}

        {/* The card's own date can move; this one is what counts. */}
        {deadline && deadline !== task.due_date && (
          <>
            <dt className="text-muted-foreground">{t("briefDue")}</dt>
            <dd className="flex min-h-7 flex-col justify-center px-2.5">
              <span className="tabular-nums">{f.date(deadline)}</span>
              {brief.paused_days > 0 && (
                <span className="text-tertiary-foreground">
                  {t("pausedDays", { n: brief.paused_days })}
                </span>
              )}
            </dd>
          </>
        )}

        <dt className="text-muted-foreground">{t("rubricScore")}</dt>
        <dd className="flex min-h-7 flex-wrap items-center gap-2 px-2.5">
          {average !== null && (
            <span className="tabular-nums">{f.rubric(average)}</span>
          )}
          <RubricChip average={average} />
        </dd>
      </dl>

      {isAdmin && brief.output_type === null && (
        <p className="text-muted-foreground">{t("otherTaskHint")}</p>
      )}
      {brief.note && <p className="whitespace-pre-line">{brief.note}</p>}
      {brief.output_type !== null &&
        average !== null &&
        average >= RUBRIC_PASS &&
        task.status !== "done" && (
          <p className="text-muted-foreground">{t("briefMoveDone")}</p>
        )}
      {isAdmin &&
        (inReview ? (
          <Button
            size="sm"
            variant={average === null ? "default" : "outline"}
            className="self-start"
            onClick={() => setForm((p) => ({ open: true, key: p.key + 1 }))}
          >
            {t(average === null ? "addReview" : "editReview")}
          </Button>
        ) : (
          <p className="text-muted-foreground">{t("briefScoreLater")}</p>
        ))}
      {form.key > 0 && (
        <BriefScoreDialog
          key={form.key}
          open={form.open}
          onOpenChange={(open) => setForm((p) => ({ ...p, open }))}
          taskId={task.id}
          title={task.title}
          brief={brief}
          onSaved={refresh}
        />
      )}
    </section>
  )
}

/** The switch in a project's settings: is this the KPI board? Turning it on
 *  takes it over from another project. */
export function KpiBoardSwitch({
  projectId,
  on,
}: {
  projectId: string
  on: boolean
}) {
  const t = useT("kpi")
  const queryClient = useQueryClient()
  const invalidate = useInvalidate(projectId)
  const [saving, setSaving] = React.useState(false)
  return (
    <Switch
      checked={on}
      disabled={saving}
      aria-label={t("boardTitle")}
      onCheckedChange={async (next) => {
        setSaving(true)
        const result = await setKpiBoard(next ? projectId : null).catch(() => ({
          success: false,
          error: t("errSave"),
        }))
        if (!result.success) toast.error(result.error ?? t("errSave"))
        await Promise.all([
          invalidate("workspace"),
          queryClient.invalidateQueries({ queryKey: KPI_BOARD_KEY }),
          queryClient.invalidateQueries({ queryKey: ["kpi-internal"] }),
        ])
        setSaving(false)
      }}
    />
  )
}
