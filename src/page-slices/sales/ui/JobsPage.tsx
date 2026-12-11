"use client"

import { ConfirmDialog } from "@/components/confirm-dialog"
import { EmptyState } from "@/components/empty-state"
import { SegmentedControl } from "@/components/segmented-control"
import {
  SplitPane,
  SplitPaneDetail,
  SplitPaneHead,
  SplitPaneList,
  SplitPaneScroll,
  SplitPaneTitle,
  splitPaneItemClassName,
  splitPaneSearchClassName,
} from "@/components/split-pane"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { siteConfig } from "@/app/siteConfig"
import { copyText } from "@/shared/context-menu"
import { useDateLocale, useT } from "@/shared/i18n/client"
import { RiSearchLine } from "@/shared/ui/lucide-icons"
import {
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  RotateCw,
  Sparkles,
  TriangleAlert,
} from "@/components/icons"
import type { MessageKey } from "@/shared/i18n/messages"
import { format, formatDistanceToNowStrict } from "date-fns"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { JobBrief } from "./JobBrief"
import {
  FIT_LABEL,
  KIND_LABEL,
  SOURCE_BADGE,
  searchRunning,
  sendPending,
  useJobSearch,
  useJobWriter,
  useJobs,
  useSendJob,
  useStartJobSearch,
  type MikelAskError,
  type Job,
  type JobFit,
  type JobStatus,
} from "../model/data"

type Tab = "new" | "approved" | "sent" | "skipped"

/** Which tab a job sits in: a failed send comes back to Baru. */
const tabOf = (status: JobStatus): Tab => (status === "failed" ? "new" : status)

const SITE: Record<Job["source"], string> = {
  dribbble: "Dribbble",
  behance: "Behance",
  other: "Web",
}

const FIT_BADGE: Record<JobFit, "success" | "warning" | "secondary"> = {
  high: "success",
  medium: "warning",
  low: "secondary",
}

/**
 * Sales → Jobs: what Mikel (Hermes) found on Dribbble and Behance, each
 * with his summary and a draft reply. Read, edit the draft, then approve:
 * Mikel sends approved drafts as written and marks them sent (they then
 * show in the pipeline under Dihubungi). Nothing is sent without approval.
 */
export function JobsPage() {
  const t = useT("sales")
  const { data: jobs = [], isLoading } = useJobs()
  const writer = useJobWriter(() => toast.error(t("errSave")))
  const [tab, setTab] = useState<Tab>("new")
  const [query, setQuery] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const needle = query.trim().toLowerCase()

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { new: 0, approved: 0, sent: 0, skipped: 0 }
    for (const job of jobs) c[tabOf(job.status)]++
    return c
  }, [jobs])
  const shown = useMemo(
    () =>
      jobs.filter(
        (j) =>
          tabOf(j.status) === tab &&
          (!needle ||
            [j.title, j.client_name, j.summary, SITE[j.source]]
              .filter(Boolean)
              .join(" ")
              .toLowerCase()
              .includes(needle)),
      ),
    [jobs, tab, needle],
  )
  // The open job: the one picked while it's in this tab, else the first.
  const selected = shown.find((j) => j.id === selectedId) ?? shown[0] ?? null

  const tabLabel = (key: Tab, label: string) => (
    <span className="flex items-center gap-1.5">
      {label}
      {counts[key] > 0 && (
        <span className="text-muted-foreground tabular-nums">
          {counts[key]}
        </span>
      )}
    </span>
  )

  return (
    <SplitPane>
      <SplitPaneList className="lg:w-96">
        <SplitPaneHead>
          <SplitPaneTitle
            title={t("jobsTitle")}
            count={jobs.length}
            actions={<SearchButton />}
          />
          <SegmentedControl<Tab>
            value={tab}
            onChange={setTab}
            items={[
              { value: "new", label: tabLabel("new", t("tabNew")) },
              {
                value: "approved",
                label: tabLabel("approved", t("tabApproved")),
              },
              { value: "sent", label: t("tabSent") },
              { value: "skipped", label: t("tabSkipped") },
            ]}
          />
          <InputGroup className={splitPaneSearchClassName}>
            <InputGroupAddon>
              <RiSearchLine />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              placeholder={t("jobsSearch")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </InputGroup>
        </SplitPaneHead>

        <SplitPaneScroll>
          {isLoading ? (
            <div className="flex justify-center py-16">
              <Spinner className="size-6" />
            </div>
          ) : jobs.length === 0 ? (
            <EmptyState
              placement="inner"
              title={t("jobsEmptyTitle")}
              description={t("jobsEmptyDesc")}
              icon={<Sparkles className="size-5" />}
            />
          ) : shown.length === 0 ? (
            <EmptyState
              placement="inner"
              title={needle ? t("jobsNoMatch") : t("jobsEmptyTab")}
              icon={
                needle ? (
                  <RiSearchLine className="size-5" />
                ) : (
                  <Sparkles className="size-5" />
                )
              }
            />
          ) : (
            shown.map((job) => (
              <JobRow
                key={job.id}
                job={job}
                active={job.id === selected?.id}
                onSelect={() => setSelectedId(job.id)}
              />
            ))
          )}
        </SplitPaneScroll>
      </SplitPaneList>

      <SplitPaneDetail aria-label={t("jobsTitle")}>
        {selected ? (
          <JobDetail
            key={selected.id}
            job={selected}
            onPatch={(patch, done, after) =>
              writer.mutate(
                { id: selected.id, patch },
                {
                  onSuccess: () => {
                    if (done) toast.success(done)
                    after?.()
                  },
                },
              )
            }
          />
        ) : (
          <div className="flex flex-1 items-center justify-center p-4">
            <EmptyState
              placement="inner"
              title={isLoading ? "" : t("jobsPick")}
              icon={<Sparkles className="size-5" />}
            />
          </div>
        )}
      </SplitPaneDetail>
    </SplitPane>
  )
}

/** Where the job is from (Dribbble pink, Behance blue) and what it is. */
function JobTags({ job }: { job: Job }) {
  const t = useT("sales")
  return (
    <>
      <Badge variant={SOURCE_BADGE[job.source]}>{SITE[job.source]}</Badge>
      <Badge variant="secondary">{t(KIND_LABEL[job.kind])}</Badge>
    </>
  )
}

function JobRow({
  job,
  active,
  onSelect,
}: {
  job: Job
  active: boolean
  onSelect: () => void
}) {
  const t = useT("sales")
  const dateLocale = useDateLocale()
  const meta = [job.client_name, job.budget].filter(Boolean).join(" · ")
  return (
    <button
      type="button"
      aria-current={active || undefined}
      onClick={onSelect}
      className={cn(splitPaneItemClassName(active), "flex-col gap-1 px-3 py-3")}
    >
      <span className="text-tertiary-foreground text-meta flex items-center gap-1.5 tabular-nums">
        {job.status === "failed" && (
          <TriangleAlert
            aria-label={t("failedNote")}
            className="text-warning size-3.5 shrink-0"
          />
        )}
        <JobTags job={job} />
        <span className="truncate">
          {formatDistanceToNowStrict(new Date(job.created_at), {
            addSuffix: true,
            locale: dateLocale,
          })}
        </span>
      </span>
      <span className="text-foreground line-clamp-2 text-sm">{job.title}</span>
      {(meta || job.fit) && (
        <span className="text-muted-foreground text-meta flex min-w-0 items-center gap-2">
          <span className="truncate">{meta}</span>
          {job.fit && (
            <Badge variant={FIT_BADGE[job.fit]} className="ml-auto shrink-0">
              {t(FIT_LABEL[job.fit])}
            </Badge>
          )}
        </span>
      )}
    </button>
  )
}

function JobDetail({
  job,
  onPatch,
}: {
  job: Job
  /** `done`: the toast once it's saved; `after`: then this. */
  onPatch: (
    patch: { status?: JobStatus; draft?: string },
    done?: string,
    after?: () => void,
  ) => void
}) {
  const t = useT("sales")
  const dateLocale = useDateLocale()
  const editable = job.status === "new" || job.status === "failed"
  const [draft, setDraft] = useState(job.draft ?? "")
  // Mikel may revise the draft while it's open: take his while untouched.
  useEffect(() => setDraft(job.draft ?? ""), [job.draft])
  const dirty = draft !== (job.draft ?? "")
  const when = (iso: string | null) =>
    iso
      ? format(new Date(iso), "d MMM yyyy, HH:mm", { locale: dateLocale })
      : ""

  const saveDraft = () => dirty && onPatch({ draft })
  // Sending can't be taken back: a confirm first, then Mikel sends it now.
  const [confirming, setConfirming] = useState(false)
  const send = useSendJob()
  const sending = send.isPending || sendPending(job)
  const askSend = () =>
    send.mutate(job.id, {
      onSuccess: () => toast.success(t("sendAsked")),
      onError: (error) =>
        toast.error(
          t(SEND_ERROR[error.message as MikelAskError] ?? "researchFailed"),
        ),
    })
  const approve = () => {
    if (!draft.trim()) return void toast.error(t("emptyDraft"))
    setConfirming(true)
  }
  const confirmSend = () => {
    setConfirming(false)
    if (job.status === "approved") return askSend()
    onPatch({ draft, status: "approved" }, undefined, askSend)
  }

  const facts = [
    job.client_name && [t("client"), job.client_name],
    job.budget && [t("budget"), job.budget],
    job.posted_at && [
      t("posted"),
      format(new Date(job.posted_at), "d MMM yyyy", { locale: dateLocale }),
    ],
  ].filter(Boolean) as [string, string][]

  return (
    <>
      {/* The bar, level with the list's title row: where it's from, and
          a way to copy its link or open it on the site (as Outreach). */}
      <div className="border-border flex shrink-0 items-center gap-2 border-b px-6 pt-3 pb-3 lg:pt-5">
        <div className="text-muted-foreground text-meta flex h-9 min-w-0 flex-1 items-center gap-1.5">
          <JobTags job={job} />
          <span className="truncate">
            {t("foundBy", { name: job.found_by, date: when(job.created_at) })}
          </span>
        </div>
        {job.url && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("copyLink")}
                  className="text-muted-foreground hover:text-foreground"
                  onClick={async () =>
                    job.url &&
                    (await copyText(job.url)) &&
                    toast.success(t("copied"))
                  }
                />
              }
            >
              <Copy />
            </TooltipTrigger>
            <TooltipContent>{t("copyLink")}</TooltipContent>
          </Tooltip>
        )}
        {job.url && (
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<a href={job.url} target="_blank" rel="noreferrer" />}
          >
            {t("openOn", { site: SITE[job.source] })}
            <ArrowUpRight data-icon="inline-end" />
          </Button>
        )}
      </div>

      {/* Block scroller (scroll-pane), so both sides keep the same room. */}
      <div className="scroll-pane scroll-fade pane-px-6 lg:pane-px-12 min-h-0 flex-1 pt-8 pb-12">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <h2 className="text-heading min-w-0 flex-1 text-lg font-medium">
                {job.title}
              </h2>
              {job.fit && (
                <Badge variant={FIT_BADGE[job.fit]} className="mt-1 shrink-0">
                  {t(FIT_LABEL[job.fit])}
                </Badge>
              )}
            </div>
            {facts.length > 0 && (
              <dl className="text-meta flex flex-wrap gap-x-6 gap-y-1">
                {facts.map(([label, value]) => (
                  <div key={label} className="flex gap-1.5">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="text-foreground tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <JobBrief summary={job.summary} original={job.original_text} />

          <section className="flex flex-col gap-2">
            <h3 className="text-muted-foreground text-meta">{t("draft")}</h3>
            {editable ? (
              <>
                <Textarea
                  aria-label={t("draft")}
                  value={draft}
                  rows={10}
                  maxLength={8000}
                  placeholder={t("draftPlaceholder")}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={saveDraft}
                  className="min-h-48 leading-relaxed"
                />
                <p className="text-tertiary-foreground text-meta">
                  {t("draftHint")}
                </p>
              </>
            ) : (
              <p className="text-foreground/90 rounded-card border-border border px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                {job.draft || t("noSummary")}
              </p>
            )}
          </section>
        </div>
      </div>

      {/* What can happen next, by status. */}
      <div className="border-border flex shrink-0 flex-wrap items-center gap-2 border-t px-6 py-3">
        <StatusNote job={job} when={when} />
        <div className="ml-auto flex items-center gap-2">
          {editable && (
            <>
              <Button
                variant="outline"
                onClick={() => onPatch({ status: "skipped" }, t("skipped"))}
              >
                {t("skip")}
              </Button>
              <Button onClick={approve}>
                <Check data-icon="inline-start" />
                {job.status === "failed" ? t("retry") : t("approve")}
              </Button>
            </>
          )}
          {job.status === "approved" && !sending && (
            <>
              <Button
                variant="outline"
                onClick={() => onPatch({ status: "new" }, t("cancelled"))}
              >
                {t("cancelApproval")}
              </Button>
              <Button onClick={() => setConfirming(true)}>
                <Check data-icon="inline-start" />
                {t("sendNow")}
              </Button>
            </>
          )}
          {job.status === "skipped" && (
            <Button
              variant="outline"
              onClick={() => onPatch({ status: "new" }, t("restored"))}
            >
              {t("unskip")}
            </Button>
          )}
          {job.status === "sent" && job.deal_id && (
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href={siteConfig.baseLinks.sales} />}
            >
              {t("viewDeal")}
            </Button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("sendConfirmTitle", {
          name: job.client_name || job.title,
        })}
        description={t("sendConfirmDesc", { site: SITE[job.source] })}
        confirmText={t("sendConfirm")}
        cancelText={t("sendCheckAgain")}
        onConfirm={confirmSend}
      />
    </>
  )
}

const SEND_ERROR: Record<MikelAskError, MessageKey<"sales">> = {
  not_approved: "researchFailed",
  rate_limited: "researchRateLimited",
  not_configured: "researchNotConfigured",
  upstream: "researchFailed",
}

/**
 * "Cari job": Mikel looks for new jobs on Dribbble and Behance now; they
 * come into the list by themselves. Spins while his search runs (anyone's),
 * and says what he found when it ends.
 */
function SearchButton() {
  const t = useT("sales")
  const { data: search } = useJobSearch()
  const start = useStartJobSearch()
  const running = start.isPending || searchRunning(search)
  // Done while the page is open: what came of it.
  const [watching, setWatching] = useState<string | null>(null)
  useEffect(() => {
    if (search && !search.finished_at) setWatching(search.id)
    else if (search?.finished_at && watching === search.id) {
      setWatching(null)
      toast.success(
        search.found
          ? t("jobSearchDone", { count: search.found })
          : t("jobSearchDoneNone"),
      )
    }
  }, [search, watching, t])
  const label = running ? t("jobSearching") : t("jobSearch")
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            disabled={running}
            className="text-muted-foreground hover:text-foreground"
            onClick={() =>
              start.mutate(undefined, {
                onSuccess: () => toast.success(t("jobSearchAsked")),
                onError: (error) =>
                  toast.error(
                    t(
                      SEND_ERROR[error.message as MikelAskError] ??
                        "researchFailed",
                    ),
                  ),
              })
            }
          />
        }
      >
        {running ? <Spinner /> : <RotateCw />}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function StatusNote({
  job,
  when,
}: {
  job: Job
  when: (iso: string | null) => string
}) {
  const t = useT("sales")
  if (sendPending(job))
    return (
      <span className="text-muted-foreground text-meta flex items-center gap-1.5">
        <Spinner className="size-3.5 shrink-0" />
        {t("sendingNote")}
      </span>
    )
  if (job.status === "approved")
    return (
      <span className="text-muted-foreground text-meta flex items-center gap-1.5">
        <Clock className="size-3.5 shrink-0" />
        {t("queuedNote", { date: when(job.approved_at) })}
      </span>
    )
  if (job.status === "sent")
    return (
      <span className="text-success-ink text-meta flex items-center gap-1.5">
        <Check className="size-3.5 shrink-0" />
        {t("sentNote", { date: when(job.sent_at) })}
      </span>
    )
  if (job.status === "failed")
    return (
      <span className="text-warning-ink text-meta flex min-w-0 items-center gap-1.5">
        <TriangleAlert className="size-3.5 shrink-0" />
        <span className="truncate">
          {t("failedNote")}
          {job.status_note ? `: ${job.status_note}` : ""}
        </span>
      </span>
    )
  return null
}
