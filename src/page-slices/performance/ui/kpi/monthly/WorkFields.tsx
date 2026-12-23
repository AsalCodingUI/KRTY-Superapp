"use client"

import type { WorkLog } from "@/app/(main)/performance/actions/kpi-inputs-actions"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useT } from "@/shared/i18n/client"

/** Both forms cap titles like the tables (kpi_monthly_inputs.sql). */
const MAX_TITLE = 200
const NONE = "none"

/** Whose work, what it's called and which project it belongs to: the start
 *  of the review and the delay form. */
export function WorkFields({
  people,
  projects,
  userId,
  title,
  projectId,
  withProject = true,
  disabled = false,
  onChange,
}: {
  /** Whoever may be picked. */
  people: WorkLog["people"]
  projects: WorkLog["projects"]
  userId: string
  title: string
  projectId: string | null
  withProject?: boolean
  disabled?: boolean
  onChange: (patch: {
    userId?: string
    title?: string
    projectId?: string | null
  }) => void
}) {
  const t = useT("kpi")
  // A project the viewer can't open isn't in the list: keep it as it is.
  const hidden = projectId && !projects.some((p) => p.id === projectId)
  return (
    <>
      <div className="gap-field flex flex-col">
        <Label htmlFor="work-title">{t("workTitle")}</Label>
        <Input
          id="work-title"
          required
          disabled={disabled}
          maxLength={MAX_TITLE}
          placeholder={t("workTitlePlaceholder")}
          value={title}
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
        <div className="gap-field flex min-w-0 flex-col">
          <Label>{t("person")}</Label>
          <Select
            value={userId || null}
            disabled={disabled}
            onValueChange={(v) => v && onChange({ userId: v as string })}
          >
            <SelectTrigger className="w-full" aria-label={t("person")}>
              <SelectValue placeholder={t("pickPerson")} />
            </SelectTrigger>
            <SelectContent>
              {people.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {withProject && (
          <div className="gap-field flex min-w-0 flex-col">
            <Label>{t("project")}</Label>
            <Select
              value={projectId ?? NONE}
              disabled={disabled}
              onValueChange={(v) =>
                v && onChange({ projectId: v === NONE ? null : (v as string) })
              }
            >
              <SelectTrigger className="w-full" aria-label={t("project")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{t("noProject")}</SelectItem>
                {hidden && (
                  <SelectItem value={projectId}>{t("otherProject")}</SelectItem>
                )}
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
    </>
  )
}
