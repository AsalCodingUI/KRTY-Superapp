"use client"

import { ConfirmDialog } from "@/components/confirm-dialog"
import { EmptyState } from "@/components/empty-state"
import { Markdown } from "@/components/markdown"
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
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
import type { MessageKey } from "@/shared/i18n/messages"
import { pitchUrl } from "@/shared/lib/client-site"
import { RiAddLine, RiMoreFill, RiSearchLine } from "@/shared/ui/lucide-icons"
import {
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  Mail,
  Send,
  Sparkles,
  TriangleAlert,
} from "@/components/icons"
import { format, formatDistanceToNowStrict } from "date-fns"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import {
  PITCH_STAGE_LABEL,
  fillTemplate,
  useEmailTemplate,
  usePitchWriter,
  usePitches,
  deployPending,
  researchPending,
  useDeployPitch,
  useResearchPitch,
  type Pitch,
  type PitchPatch,
  type PitchStage,
  type MikelError,
} from "../model/pitches"
import { EditPitchDialog, NewPitchDialog, TemplateDialog } from "./PitchDialogs"

type Tab = "active" | "sent" | "closed"

const tabOf = (stage: PitchStage): Tab =>
  stage === "sent" || stage === "replied"
    ? "sent"
    : stage === "closed"
      ? "closed"
      : "active"

export const PITCH_BADGE: Record<
  PitchStage,
  "secondary" | "info" | "default" | "warning" | "success"
> = {
  found: "secondary",
  redesign: "secondary",
  live: "info",
  sent: "warning",
  replied: "success",
  closed: "secondary",
}

/** The link as written in an email: no https://. */
export const shortLink = (slug: string) =>
  pitchUrl(slug).replace(/^https?:\/\//, "")
const bare = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "")

/**
 * Sales → Outreach, the manual pitch, laid out as Jobs: find a website that
 * could be better, redesign it on GitHub; the AI deploys it to Niagahoster
 * and fills the hosting (sales_update_pitch); the prospect gets a short
 * link (preview.kretyastudio.com/<slug>/) in an email from the base template.
 * Every pitch is a deal in the pipeline (badge Outreach): sent moves it to
 * Dihubungi, replied to Proposal.
 */
export function OutreachPage() {
  const t = useT("sales")
  const { data: pitches = [], isLoading } = usePitches()
  const writer = usePitchWriter(() => toast.error(t("errSave")))
  const [tab, setTab] = useState<Tab>("active")
  const [query, setQuery] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Pitch | null>(null)
  const [editingTemplate, setEditingTemplate] = useState(false)
  const needle = query.trim().toLowerCase()

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { active: 0, sent: 0, closed: 0 }
    for (const p of pitches) c[tabOf(p.stage)]++
    return c
  }, [pitches])
  const shown = useMemo(
    () =>
      pitches.filter(
        (p) =>
          tabOf(p.stage) === tab &&
          (!needle ||
            [p.company, p.website_url, p.slug, p.contact_email]
              .filter(Boolean)
              .join(" ")
              .toLowerCase()
              .includes(needle)),
      ),
    [pitches, tab, needle],
  )
  const selected = shown.find((p) => p.id === selectedId) ?? shown[0] ?? null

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
            title={t("outreachTitle")}
            count={pitches.length}
            actions={
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("newPitch")}
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => setCreating(true)}
                    />
                  }
                >
                  <RiAddLine />
                </TooltipTrigger>
                <TooltipContent>{t("newPitch")}</TooltipContent>
              </Tooltip>
            }
          />
          <SegmentedControl<Tab>
            value={tab}
            onChange={setTab}
            items={[
              { value: "active", label: tabLabel("active", t("filterActive")) },
              { value: "sent", label: tabLabel("sent", t("filterSent")) },
              { value: "closed", label: t("filterClosed") },
            ]}
          />
          <InputGroup className={splitPaneSearchClassName}>
            <InputGroupAddon>
              <RiSearchLine />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              placeholder={t("pitchSearch")}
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
          ) : pitches.length === 0 ? (
            <EmptyState
              placement="inner"
              title={t("pitchesEmptyTitle")}
              description={t("pitchesEmptyDesc")}
              icon={<Send className="size-5" />}
            />
          ) : shown.length === 0 ? (
            <EmptyState
              placement="inner"
              title={needle ? t("jobsNoMatch") : t("jobsEmptyTab")}
              icon={
                needle ? (
                  <RiSearchLine className="size-5" />
                ) : (
                  <Send className="size-5" />
                )
              }
            />
          ) : (
            shown.map((pitch) => (
              <PitchRow
                key={pitch.id}
                pitch={pitch}
                active={pitch.id === selected?.id}
                onSelect={() => setSelectedId(pitch.id)}
              />
            ))
          )}
        </SplitPaneScroll>
      </SplitPaneList>

      <SplitPaneDetail aria-label={t("outreachTitle")}>
        {selected ? (
          <PitchDetail
            key={selected.id}
            pitch={selected}
            onPatch={(patch, done, after) =>
              writer.update.mutate(
                { id: selected.id, patch },
                {
                  onSuccess: () => {
                    if (done) toast.success(done)
                    after?.()
                  },
                },
              )
            }
            onEdit={() => setEditing(selected)}
            onEditTemplate={() => setEditingTemplate(true)}
            onDelete={() =>
              writer.remove.mutate(selected.id, {
                onSuccess: () => toast.success(t("pitchDeleted")),
              })
            }
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
            <EmptyState
              placement="inner"
              title={isLoading ? "" : t("pitchPick")}
              icon={<Send className="size-5" />}
            />
            {!isLoading && (
              <Button variant="outline" onClick={() => setCreating(true)}>
                <RiAddLine data-icon="inline-start" />
                {t("newPitch")}
              </Button>
            )}
          </div>
        )}
      </SplitPaneDetail>

      <NewPitchDialog
        open={creating}
        onOpenChange={setCreating}
        writer={writer}
        onCreated={(id) => {
          setTab("active")
          setSelectedId(id)
        }}
      />
      <EditPitchDialog
        pitch={editing}
        onOpenChange={(open) => !open && setEditing(null)}
        writer={writer}
      />
      <TemplateDialog
        open={editingTemplate}
        onOpenChange={setEditingTemplate}
      />
    </SplitPane>
  )
}

/** As a job's row: where · link · when, the company, then site + stage. */
function PitchRow({
  pitch,
  active,
  onSelect,
}: {
  pitch: Pitch
  active: boolean
  onSelect: () => void
}) {
  const t = useT("sales")
  const dateLocale = useDateLocale()
  return (
    <button
      type="button"
      aria-current={active || undefined}
      onClick={onSelect}
      className={cn(splitPaneItemClassName(active), "flex-col gap-1 px-3 py-3")}
    >
      <span className="text-tertiary-foreground text-meta truncate tabular-nums">
        {t("sourceOutreach")} · /{pitch.slug} ·{" "}
        {formatDistanceToNowStrict(new Date(pitch.created_at), {
          addSuffix: true,
          locale: dateLocale,
        })}
      </span>
      <span className="text-foreground line-clamp-2 text-sm">
        {pitch.company}
      </span>
      <span className="text-muted-foreground text-meta flex min-w-0 items-center gap-2">
        <span className="truncate">
          {pitch.website_url ? bare(pitch.website_url) : ""}
        </span>
        <Badge variant={PITCH_BADGE[pitch.stage]} className="ml-auto shrink-0">
          {t(PITCH_STAGE_LABEL[pitch.stage])}
        </Badge>
      </span>
    </button>
  )
}

/** As a job's detail: bar, title + badge, facts, notes, the email, actions. */
const MIKEL_ERROR: Record<MikelError, MessageKey<"sales">> = {
  no_website: "researchNoWebsite",
  no_repo: "deployNoRepo",
  rate_limited: "researchRateLimited",
  not_configured: "researchNotConfigured",
  upstream: "researchFailed",
}

function PitchDetail({
  pitch,
  onPatch,
  onEdit,
  onEditTemplate,
  onDelete,
}: {
  pitch: Pitch
  onPatch: (patch: PitchPatch, done?: string, after?: () => void) => void
  onEdit: () => void
  onEditTemplate: () => void
  onDelete: () => void
}) {
  const t = useT("sales")
  const dateLocale = useDateLocale()
  const { data: template } = useEmailTemplate()
  const [deleting, setDeleting] = useState(false)
  const research = useResearchPitch()
  const researching = research.isPending || researchPending(pitch)
  const runResearch = () =>
    research.mutate(pitch.id, {
      onSuccess: () => toast.success(t("researchAsked")),
      onError: (error) =>
        toast.error(
          t(MIKEL_ERROR[error.message as MikelError] ?? "researchFailed"),
        ),
    })
  const link = pitchUrl(pitch.slug)
  const live = Boolean(pitch.preview_url)
  const editable = pitch.stage !== "sent" && pitch.stage !== "replied"
  const [subject, setSubject] = useState(pitch.email_subject ?? "")
  const [body, setBody] = useState(pitch.email_body ?? "")
  useEffect(() => setSubject(pitch.email_subject ?? ""), [pitch.email_subject])
  useEffect(() => setBody(pitch.email_body ?? ""), [pitch.email_body])
  const when = (iso: string | null) =>
    iso
      ? format(new Date(iso), "d MMM yyyy, HH:mm", { locale: dateLocale })
      : ""
  const save = (key: "email_subject" | "email_body", value: string) =>
    value !== (pitch[key] ?? "") && onPatch({ [key]: value || null })

  const fromTemplate = () => {
    if (!template) return
    const filled = fillTemplate(template, {
      company: pitch.company,
      website: pitch.website_url ? bare(pitch.website_url) : "",
      link: shortLink(pitch.slug),
    })
    onPatch({ email_subject: filled.subject, email_body: filled.body })
  }
  const mailto = `mailto:${encodeURIComponent(pitch.contact_email ?? "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

  const facts: [string, React.ReactNode][] = [
    [
      t("pitchWebsite"),
      pitch.website_url ? <Ext href={pitch.website_url} /> : null,
    ],
    [t("pitchEmail"), pitch.contact_email],
    [t("pitchRequestedBy"), pitch.requested_by],
  ]

  return (
    <>
      {/* The bar: where it's from, the prospect's link to copy or open. */}
      <div className="border-border flex shrink-0 items-center gap-2 border-b px-6 pt-3 pb-3 lg:pt-5">
        <div className="text-muted-foreground text-meta flex h-9 min-w-0 flex-1 items-center gap-1.5">
          <span className="truncate">
            {t("sourceOutreach")} · {shortLink(pitch.slug)}
          </span>
        </div>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("copyLink")}
                className="text-muted-foreground hover:text-foreground"
                onClick={async () =>
                  (await copyText(link)) && toast.success(t("copied"))
                }
              />
            }
          >
            <Copy />
          </TooltipTrigger>
          <TooltipContent>{t("copyLink")}</TooltipContent>
        </Tooltip>
        {live && (
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<a href={link} target="_blank" rel="noreferrer" />}
          >
            {t("openLink")}
            <ArrowUpRight data-icon="inline-end" />
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("more")}
                className="text-muted-foreground hover:text-foreground"
              />
            }
          >
            <RiMoreFill />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuItem onClick={onEdit}>
              {t("editPitch")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onEditTemplate}>
              {t("template")}
            </DropdownMenuItem>
            {pitch.stage === "closed" ? (
              <DropdownMenuItem
                onClick={() => onPatch({ stage: live ? "live" : "found" })}
              >
                {t("reopen")}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => onPatch({ stage: "closed" })}>
                {t("markClosed")}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setDeleting(true)}
            >
              {t("pitchDelete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Block scroller (scroll-pane), so both sides keep the same room. */}
      <div className="scroll-pane scroll-fade pane-px-6 lg:pane-px-12 min-h-0 flex-1 pt-8 pb-12">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <h2 className="text-heading min-w-0 flex-1 text-lg font-medium">
                {pitch.company}
              </h2>
              <Badge
                variant={PITCH_BADGE[pitch.stage]}
                className="mt-1 shrink-0"
              >
                {t(PITCH_STAGE_LABEL[pitch.stage])}
              </Badge>
            </div>
            <dl className="text-meta grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5">
              {facts.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-foreground min-w-0 truncate tabular-nums">
                    {value || (
                      <span className="text-tertiary-foreground">–</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {pitch.stage !== "closed" && (
            <RedesignSection pitch={pitch} onPatch={onPatch} />
          )}

          {(pitch.research || pitch.website_url) && (
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-muted-foreground text-meta">
                  {t("pitchResearch")}
                </h3>
                {pitch.website_url && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-foreground -my-1"
                    disabled={researching}
                    onClick={runResearch}
                  >
                    {researching ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <Sparkles data-icon="inline-start" />
                    )}
                    {pitch.research ? t("researchRerun") : t("researchRun")}
                  </Button>
                )}
              </div>
              {researching ? (
                <p className="text-muted-foreground text-sm">
                  {t("researchReading")}
                </p>
              ) : pitch.research ? (
                <Markdown className="text-foreground/90 text-sm leading-relaxed">
                  {pitch.research}
                </Markdown>
              ) : (
                <p className="text-muted-foreground text-sm">
                  {t("researchEmpty")}
                </p>
              )}
            </section>
          )}

          {pitch.notes && (
            <section className="flex flex-col gap-2">
              <h3 className="text-muted-foreground text-meta">
                {t("fieldNotes")}
              </h3>
              <p className="text-foreground/90 text-sm leading-relaxed whitespace-pre-wrap">
                {pitch.notes}
              </p>
            </section>
          )}

          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-muted-foreground text-meta">
                {t("stepEmail")}
              </h3>
              {editable && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground hover:text-foreground -my-1"
                  onClick={fromTemplate}
                >
                  {t("fromTemplate")}
                </Button>
              )}
            </div>
            {editable ? (
              <>
                <Input
                  aria-label={t("emailSubject")}
                  placeholder={t("emailSubject")}
                  value={subject}
                  maxLength={300}
                  onChange={(e) => setSubject(e.target.value)}
                  onBlur={() => save("email_subject", subject)}
                />
                <Textarea
                  aria-label={t("emailBody")}
                  value={body}
                  rows={12}
                  maxLength={8000}
                  onChange={(e) => setBody(e.target.value)}
                  onBlur={() => save("email_body", body)}
                  className="min-h-48 leading-relaxed"
                />
                <p className="text-tertiary-foreground text-meta">
                  {t("emailHint")}
                </p>
              </>
            ) : (
              <div className="rounded-card border-border text-foreground/90 border px-4 py-3 text-sm leading-relaxed">
                <p className="text-foreground pb-2 font-medium">{subject}</p>
                <p className="whitespace-pre-wrap">{body}</p>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* What can happen next, by stage. */}
      <div className="border-border flex shrink-0 flex-wrap items-center gap-2 border-t px-6 py-3">
        <StatusNote pitch={pitch} when={when} />
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="outline"
            onClick={async () =>
              (await copyText(`${subject}\n\n${body}`)) &&
              toast.success(t("copied"))
            }
          >
            <Copy data-icon="inline-start" />
            {t("copyEmail")}
          </Button>
          {editable && (
            <Button
              variant="outline"
              nativeButton={false}
              render={<a href={mailto} />}
            >
              <Mail data-icon="inline-start" />
              {t("openMail")}
            </Button>
          )}
          {editable && pitch.stage !== "closed" && (
            <Button
              disabled={!live}
              onClick={() => onPatch({ stage: "sent" }, t("pitchSent"))}
            >
              <Check data-icon="inline-start" />
              {t("markSent")}
            </Button>
          )}
          {pitch.stage === "sent" && (
            <Button
              onClick={() => onPatch({ stage: "replied" }, t("pitchReplied"))}
            >
              <Check data-icon="inline-start" />
              {t("markReplied")}
            </Button>
          )}
          {pitch.stage === "replied" && (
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
        open={deleting}
        onOpenChange={setDeleting}
        title={t("pitchDeleteTitle", { name: pitch.company })}
        description={t("pitchDeleteDesc")}
        confirmText={t("pitchDelete")}
        variant="destructive"
        onConfirm={() => {
          setDeleting(false)
          onDelete()
        }}
      />
    </>
  )
}

/**
 * The redesign's way to the prospect: paste the GitHub link and Mikel
 * builds it onto preview.kretyastudio.com/<slug>/ (asked at once), then
 * its state: deploying, failed (his reason), live, or not yet.
 */
function RedesignSection({
  pitch,
  onPatch,
}: {
  pitch: Pitch
  onPatch: (patch: PitchPatch, done?: string, after?: () => void) => void
}) {
  const t = useT("sales")
  const deploy = useDeployPitch()
  const [repo, setRepo] = useState("")
  const deploying = deploy.isPending || deployPending(pitch)
  const runDeploy = () =>
    deploy.mutate(pitch.id, {
      onSuccess: () => toast.success(t("deployAsked")),
      onError: (error) =>
        toast.error(
          t(MIKEL_ERROR[error.message as MikelError] ?? "researchFailed"),
        ),
    })
  const saveRepo = (e: React.FormEvent) => {
    e.preventDefault()
    const value = repo.trim()
    if (!value) return
    const url = /^https?:\/\//i.test(value) ? value : `https://${value}`
    onPatch(
      {
        repo_url: url,
        // A repo means the redesign has started.
        ...(pitch.stage === "found" ? { stage: "redesign" as const } : {}),
      },
      undefined,
      runDeploy,
    )
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-muted-foreground text-meta">{t("redesignTitle")}</h3>
      {!pitch.repo_url ? (
        <>
          <form onSubmit={saveRepo} className="flex items-center gap-2">
            <Input
              aria-label="GitHub"
              placeholder={t("repoPlaceholder")}
              value={repo}
              maxLength={500}
              onChange={(e) => setRepo(e.target.value)}
              className="min-w-0 flex-1"
            />
            <Button type="submit" disabled={!repo.trim() || deploying}>
              {t("repoSaveDeploy")}
            </Button>
          </form>
          <p className="text-tertiary-foreground text-meta">
            {t("repoHint", { link: shortLink(pitch.slug) })}
          </p>
        </>
      ) : (
        <div className="rounded-card border-border text-meta flex flex-col gap-2 border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-muted-foreground shrink-0">GitHub</span>
            <span className="min-w-0 truncate">
              <Ext href={pitch.repo_url} />
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            {deploying ? (
              <span className="text-muted-foreground flex min-w-0 items-center gap-1.5">
                <Spinner className="size-3.5 shrink-0" />
                {t("deployingLong")}
              </span>
            ) : pitch.deploy_error ? (
              <span className="text-warning-ink flex min-w-0 items-start gap-1.5">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                <span>{t("deployFailed", { reason: pitch.deploy_error })}</span>
              </span>
            ) : pitch.preview_url ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <Check className="text-success-ink size-3.5 shrink-0" />
                <span className="truncate">
                  <Ext href={pitch.preview_url} />
                </span>
              </span>
            ) : (
              <span className="text-muted-foreground">{t("notDeployed")}</span>
            )}
            {!deploying && (
              <Button
                variant={pitch.preview_url ? "ghost" : "outline"}
                size="sm"
                className="-my-1 ml-auto shrink-0"
                onClick={runDeploy}
              >
                {pitch.preview_url
                  ? t("redeploy")
                  : pitch.deploy_error
                    ? t("deployRetry")
                    : t("deploy")}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function Ext({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="hover:text-foreground text-foreground underline-offset-2 hover:underline"
    >
      {bare(href)}
    </a>
  )
}

function StatusNote({
  pitch,
  when,
}: {
  pitch: Pitch
  when: (iso: string | null) => string
}) {
  const t = useT("sales")
  if (pitch.stage === "sent" || pitch.stage === "replied")
    return (
      <span className="text-success-ink text-meta flex items-center gap-1.5">
        <Check className="size-3.5 shrink-0" />
        {t("sentNote", { date: when(pitch.sent_at) })}
      </span>
    )
  if (!pitch.preview_url && pitch.stage !== "closed")
    return (
      <span className="text-muted-foreground text-meta flex items-center gap-1.5">
        <Clock className="size-3.5 shrink-0" />
        {!pitch.repo_url
          ? t("waitingRepo")
          : deployPending(pitch)
            ? t("deploying")
            : pitch.deploy_error
              ? t("deployFailedShort")
              : t("hostingWaiting")}
      </span>
    )
  return null
}
