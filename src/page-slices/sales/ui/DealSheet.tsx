"use client"

import { orEmpty } from "@/components/empty-value"
import { Markdown } from "@/components/markdown"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { money } from "@/entities/finance/lib/money"
import { ArrowUpRight } from "@/components/icons"
import { useDateLocale, useT } from "@/shared/i18n/client"
import { format, parseISO } from "date-fns"
import {
  SOURCE_BADGE,
  SOURCE_LABEL,
  STAGE_LABEL,
  useJobs,
  type Deal,
} from "../model/data"
import { usePitches } from "../model/pitches"
import { JobBrief } from "./JobBrief"
import { StageDot } from "./StageDot"

/**
 * A deal opened from the board: what it is, read first (source, stage,
 * value, follow-up, link, notes), then what it came from: a job's brief,
 * original text and reply, or a pitch's research and email. "Edit" opens
 * the form. Follows the deal
 * as the board updates, and closes when it's gone.
 */
export function DealSheet({
  deal,
  onOpenChange,
  onEdit,
}: {
  deal: Deal | null
  onOpenChange: (open: boolean) => void
  onEdit: (deal: Deal) => void
}) {
  return (
    <Sheet open={deal !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 data-[side=right]:sm:max-w-2xl">
        {deal && <DealDetail deal={deal} onEdit={onEdit} />}
      </SheetContent>
    </Sheet>
  )
}

function DealDetail({
  deal,
  onEdit,
}: {
  deal: Deal
  onEdit: (deal: Deal) => void
}) {
  const t = useT("sales")
  const tc = useT("common")
  const dateLocale = useDateLocale()
  // What the deal came from (the lists are cached from Jobs / Outreach).
  const { data: jobs = [] } = useJobs()
  const { data: pitches = [] } = usePitches()
  const job = jobs.find((j) => j.deal_id === deal.id)
  const pitch = pitches.find((p) => p.deal_id === deal.id)
  const day = (iso: string) =>
    format(parseISO(iso), "d MMM yyyy", { locale: dateLocale })

  const facts: [string, React.ReactNode][] = [
    [
      t("fieldSource"),
      <Badge key="source" variant={SOURCE_BADGE[deal.source]}>
        {t(SOURCE_LABEL[deal.source])}
      </Badge>,
    ],
    [
      t("fieldStage"),
      <span key="stage" className="flex items-center gap-2">
        <StageDot stage={deal.stage} />
        {t(STAGE_LABEL[deal.stage])}
      </span>,
    ],
    [t("fieldCompany"), deal.company],
    [t("fieldContact"), deal.contact_name],
    [
      t("fieldValue"),
      deal.value != null ? money(deal.value, deal.currency) : null,
    ],
    [t("fieldNextStep"), deal.next_step_at ? day(deal.next_step_at) : null],
  ]

  return (
    <>
      <SheetHeader>
        <SheetTitle className="truncate">{deal.title}</SheetTitle>
        <SheetDescription className="sr-only">
          {t(STAGE_LABEL[deal.stage])}
        </SheetDescription>
      </SheetHeader>
      <div className="scroll-pane pane-px-5 flex min-h-0 flex-1 flex-col gap-8 pt-5 pb-6">
        <dl className="text-meta grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-6 gap-y-2.5">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-foreground min-w-0 truncate tabular-nums">
                {orEmpty(value)}
              </dd>
            </div>
          ))}
        </dl>
        {job && (
          <>
            <JobBrief summary={job.summary} original={job.original_text} />
            {job.draft && (
              <Block title={t("draft")}>
                <p className="text-foreground/90 rounded-card border-border border px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                  {job.draft}
                </p>
              </Block>
            )}
          </>
        )}
        {pitch?.research && (
          <Block title={t("pitchResearch")}>
            <Markdown className="text-foreground/90 text-sm leading-relaxed">
              {pitch.research}
            </Markdown>
          </Block>
        )}
        {pitch && (pitch.email_subject || pitch.email_body) && (
          <Block title={t("dealEmail")}>
            <div className="rounded-card border-border flex flex-col gap-3 border px-4 py-3 text-sm leading-relaxed">
              {pitch.email_subject && (
                <p className="text-foreground font-medium">
                  {pitch.email_subject}
                </p>
              )}
              {pitch.email_body && (
                <p className="text-foreground/90 whitespace-pre-wrap">
                  {pitch.email_body}
                </p>
              )}
            </div>
          </Block>
        )}
        {deal.notes && (
          <Block title={t("fieldNotes")}>
            <p className="text-foreground/90 text-sm leading-relaxed whitespace-pre-wrap">
              {deal.notes}
            </p>
          </Block>
        )}
        <p className="text-tertiary-foreground text-meta">
          {t("dealUpdatedAt", { date: day(deal.updated_at) })}
        </p>
      </div>
      <SheetFooter>
        {deal.url && (
          <Button
            variant="outline"
            nativeButton={false}
            render={<a href={deal.url} target="_blank" rel="noreferrer" />}
          >
            {t("openLink")}
            <ArrowUpRight data-icon="inline-end" />
          </Button>
        )}
        <Button onClick={() => onEdit(deal)}>{tc("edit")}</Button>
      </SheetFooter>
    </>
  )
}

/** A titled part of the panel, as in Jobs and Outreach. */
function Block({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-muted-foreground text-meta">{title}</h3>
      {children}
    </section>
  )
}
