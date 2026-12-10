"use client"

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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { useT } from "@/shared/i18n/client"
import { pitchUrl } from "@/shared/lib/client-site"
import { useState } from "react"
import { toast } from "sonner"
import {
  SLUG_PATTERN,
  fillTemplate,
  slugify,
  useDeployPitch,
  useEmailTemplate,
  useSaveEmailTemplate,
  type Pitch,
  type usePitchWriter,
} from "../model/pitches"

type Writer = ReturnType<typeof usePitchWriter>

const bare = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "")

/** A new pitch: the company, its site, who to email and the link. */
export function NewPitchDialog({
  open,
  onOpenChange,
  writer,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  writer: Writer
  onCreated: (id: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open && (
          <NewPitchForm
            writer={writer}
            onDone={(id) => {
              onOpenChange(false)
              if (id) onCreated(id)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function NewPitchForm({
  writer,
  onDone,
}: {
  writer: Writer
  onDone: (id?: string) => void
}) {
  const t = useT("sales")
  const tc = useT("common")
  const { data: template } = useEmailTemplate()
  const [company, setCompany] = useState("")
  const [website, setWebsite] = useState("")
  const [email, setEmail] = useState("")
  const [slug, setSlug] = useState("")
  // The link follows the name until it's typed into.
  const [slugTouched, setSlugTouched] = useState(false)
  const [slugError, setSlugError] = useState<string | null>(null)
  const shownSlug = slugTouched ? slug : slugify(company)
  const prefix = bare(pitchUrl("x")).slice(0, -1)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!SLUG_PATTERN.test(shownSlug))
      return setSlugError(t("pitchSlugInvalid"))
    const url = website.trim()
      ? /^https?:\/\//i.test(website.trim())
        ? website.trim()
        : `https://${website.trim()}`
      : null
    const filled = template
      ? fillTemplate(template, {
          company: company.trim(),
          website: url ? bare(url) : "",
          link: bare(pitchUrl(shownSlug)),
        })
      : null
    writer.create.mutate(
      {
        company: company.trim(),
        website_url: url,
        contact_email: email.trim() || null,
        slug: shownSlug,
        email_subject: filled?.subject ?? null,
        email_body: filled?.body ?? null,
      },
      {
        onSuccess: (pitch) => {
          toast.success(t("pitchCreated"))
          onDone(pitch.id)
        },
        onError: (error) =>
          (error as { code?: string }).code === "23505"
            ? setSlugError(t("pitchSlugTaken"))
            : toast.error(t("errSave")),
      },
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("newPitch")}</DialogTitle>
        <DialogDescription>{t("newPitchDesc")}</DialogDescription>
      </DialogHeader>
      <form id="pitch-form" onSubmit={submit} className="flex flex-col gap-4">
        <div className="gap-field flex flex-col">
          <Label htmlFor="new-pitch-company">{t("pitchCompany")}</Label>
          <Input
            id="new-pitch-company"
            required
            autoFocus
            maxLength={120}
            placeholder={t("pitchCompanyPlaceholder")}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="gap-field flex flex-col">
            <Label htmlFor="new-pitch-website">{t("pitchWebsite")}</Label>
            <Input
              id="new-pitch-website"
              inputMode="url"
              maxLength={500}
              placeholder="aracor.com"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>
          <div className="gap-field flex flex-col">
            <Label htmlFor="new-pitch-email">
              {t("pitchEmail")}{" "}
              <span className="text-muted-foreground font-normal">
                ({tc("optional")})
              </span>
            </Label>
            <Input
              id="new-pitch-email"
              type="email"
              maxLength={200}
              placeholder="hello@…"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>
        <div className="gap-field flex flex-col">
          <Label htmlFor="new-pitch-slug">{t("pitchSlug")}</Label>
          <InputGroup>
            <InputGroupAddon>
              <InputGroupText>{prefix}</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              id="new-pitch-slug"
              maxLength={40}
              aria-invalid={Boolean(slugError) || undefined}
              placeholder="aracor"
              value={shownSlug}
              onChange={(e) => {
                setSlugTouched(true)
                setSlugError(null)
                setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
              }}
            />
          </InputGroup>
          <p
            className={
              slugError
                ? "text-destructive-ink text-meta"
                : "text-tertiary-foreground text-meta"
            }
          >
            {slugError ?? t("pitchSlugHint")}
          </p>
        </div>
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone()}>
          {tc("cancel")}
        </Button>
        <Button
          type="submit"
          form="pitch-form"
          disabled={writer.create.isPending || !company.trim()}
        >
          {writer.create.isPending && <Spinner data-icon="inline-start" />}
          {t("newPitch")}
        </Button>
      </DialogFooter>
    </>
  )
}

/** The base email every new pitch starts from. */
export function TemplateDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        {open && <TemplateForm onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function TemplateForm({ onDone }: { onDone: () => void }) {
  const t = useT("sales")
  const tc = useT("common")
  const { data: template, isLoading } = useEmailTemplate()
  const save = useSaveEmailTemplate()
  const [subject, setSubject] = useState<string | null>(null)
  const [body, setBody] = useState<string | null>(null)
  const shownSubject = subject ?? template?.subject ?? ""
  const shownBody = body ?? template?.body ?? ""

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    save.mutate(
      { subject: shownSubject, body: shownBody },
      {
        onSuccess: () => {
          toast.success(t("templateSaved"))
          onDone()
        },
        onError: () => toast.error(t("errSave")),
      },
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("template")}</DialogTitle>
        <DialogDescription>{t("templateDesc")}</DialogDescription>
      </DialogHeader>
      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner className="size-6" />
        </div>
      ) : (
        <form
          id="template-form"
          onSubmit={submit}
          className="flex flex-col gap-4"
        >
          <div className="gap-field flex flex-col">
            <Label htmlFor="template-subject">{t("emailSubject")}</Label>
            <Input
              id="template-subject"
              required
              maxLength={300}
              value={shownSubject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div className="gap-field flex flex-col">
            <Label htmlFor="template-body">{t("emailBody")}</Label>
            <Textarea
              id="template-body"
              required
              rows={14}
              maxLength={8000}
              value={shownBody}
              onChange={(e) => setBody(e.target.value)}
              className="leading-relaxed"
            />
          </div>
        </form>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {tc("cancel")}
        </Button>
        <Button type="submit" form="template-form" disabled={save.isPending}>
          {save.isPending && <Spinner data-icon="inline-start" />}
          {save.isPending ? tc("saving") : tc("save")}
        </Button>
      </DialogFooter>
    </>
  )
}

/** Everything about a pitch except its email (that's edited in place). */
export function EditPitchDialog({
  pitch,
  onOpenChange,
  writer,
}: {
  pitch: Pitch | null
  onOpenChange: (open: boolean) => void
  writer: Writer
}) {
  return (
    <Dialog open={pitch !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {pitch && (
          <EditPitchForm
            pitch={pitch}
            writer={writer}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function EditPitchForm({
  pitch,
  writer,
  onDone,
}: {
  pitch: Pitch
  writer: Writer
  onDone: () => void
}) {
  const t = useT("sales")
  const tc = useT("common")
  const sent = pitch.stage === "sent" || pitch.stage === "replied"
  const deploy = useDeployPitch()
  const [form, setForm] = useState({
    company: pitch.company,
    website_url: pitch.website_url ?? "",
    contact_email: pitch.contact_email ?? "",
    repo_url: pitch.repo_url ?? "",
    slug: pitch.slug,
    notes: pitch.notes ?? "",
  })
  const [error, setError] = useState<{ key: string; text: string } | null>(null)
  const set = (key: keyof typeof form, value: string) => {
    setError(null)
    setForm((f) => ({ ...f, [key]: value }))
  }
  const prefix = bare(pitchUrl("x")).slice(0, -1)
  const orNull = (v: string) => v.trim() || null
  const withScheme = (v: string) =>
    v.trim() && !/^https?:\/\//i.test(v.trim()) ? `https://${v.trim()}` : v

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!SLUG_PATTERN.test(form.slug))
      return setError({ key: "slug", text: t("pitchSlugInvalid") })
    const repo = orNull(withScheme(form.repo_url))
    // Mikel deploys again when the repo changes, or when a deployed site
    // moves to a new link (its folder is named after the slug); until he's
    // done the pitch has no hosting, so it can't be marked sent.
    const moved = form.slug !== pitch.slug && Boolean(pitch.preview_url)
    const redeploy = Boolean(repo) && (repo !== pitch.repo_url || moved)
    // With the closing slash, so "/aracor/" never matches "/aracor-2/".
    const oldLink = `${bare(pitchUrl(pitch.slug))}/`
    const relink = (text: string | null) =>
      text && text.split(oldLink).join(`${bare(pitchUrl(form.slug))}/`)
    writer.update.mutate(
      {
        id: pitch.id,
        patch: {
          company: form.company.trim(),
          website_url: orNull(withScheme(form.website_url)),
          contact_email: orNull(form.contact_email),
          repo_url: repo,
          ...(moved ? { preview_url: null } : {}),
          // The email still pointing at the old link follows the new one.
          ...(form.slug !== pitch.slug && !sent
            ? {
                email_subject: relink(pitch.email_subject),
                email_body: relink(pitch.email_body),
              }
            : {}),
          slug: form.slug,
          notes: orNull(form.notes),
          // A repo means the redesign has started.
          ...(repo && pitch.stage === "found" ? { stage: "redesign" } : {}),
        },
      },
      {
        onSuccess: () => {
          toast.success(t("pitchSaved"))
          if (redeploy)
            deploy.mutate(pitch.id, {
              onSuccess: () => toast.success(t("deployAsked")),
            })
          onDone()
        },
        onError: (err) =>
          (err as { code?: string }).code === "23505" &&
          setError({ key: "slug", text: t("pitchSlugTaken") }),
      },
    )
  }

  const field = (
    key: keyof typeof form,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) => (
    <div className="gap-field flex min-w-0 flex-col">
      <Label htmlFor={`edit-pitch-${key}`}>{label}</Label>
      <Input
        id={`edit-pitch-${key}`}
        value={form[key]}
        aria-invalid={error?.key === key || undefined}
        onChange={(e) => set(key, e.target.value)}
        maxLength={500}
        {...props}
      />
      {error?.key === key && (
        <p className="text-destructive-ink text-meta">{error.text}</p>
      )}
    </div>
  )

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("editPitch")}</DialogTitle>
        <DialogDescription>{t("editPitchDesc")}</DialogDescription>
      </DialogHeader>
      <form
        id="edit-pitch-form"
        onSubmit={submit}
        className="flex flex-col gap-4"
      >
        {field("company", t("pitchCompany"), {
          required: true,
          maxLength: 120,
        })}
        <div className="grid grid-cols-2 gap-3">
          {field("website_url", t("pitchWebsite"), {
            inputMode: "url",
            placeholder: "aracor.com",
          })}
          {field("contact_email", t("pitchEmail"), {
            type: "email",
            maxLength: 200,
            placeholder: "hello@…",
          })}
        </div>
        {field("repo_url", "GitHub", {
          inputMode: "url",
          placeholder: "github.com/…",
        })}
        <div className="gap-field flex flex-col">
          <Label htmlFor="edit-pitch-slug">{t("pitchSlug")}</Label>
          <InputGroup>
            <InputGroupAddon>
              <InputGroupText>{prefix}</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              id="edit-pitch-slug"
              maxLength={40}
              disabled={sent}
              aria-invalid={error?.key === "slug" || undefined}
              value={form.slug}
              onChange={(e) =>
                set(
                  "slug",
                  e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                )
              }
            />
          </InputGroup>
          <p
            className={
              error?.key === "slug"
                ? "text-destructive-ink text-meta"
                : "text-tertiary-foreground text-meta"
            }
          >
            {error?.key === "slug"
              ? error.text
              : form.slug !== pitch.slug && pitch.preview_url && form.repo_url
                ? t("pitchSlugMoved")
                : t("pitchSlugHint")}
          </p>
        </div>
        <div className="gap-field flex flex-col">
          <Label htmlFor="edit-pitch-notes">
            {t("fieldNotes")}{" "}
            <span className="text-muted-foreground font-normal">
              ({tc("optional")})
            </span>
          </Label>
          <Textarea
            id="edit-pitch-notes"
            rows={3}
            maxLength={4000}
            value={form.notes}
            onChange={(e) => set("notes", e.target.value)}
          />
        </div>
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {tc("cancel")}
        </Button>
        <Button
          type="submit"
          form="edit-pitch-form"
          disabled={writer.update.isPending || !form.company.trim()}
        >
          {writer.update.isPending && <Spinner data-icon="inline-start" />}
          {writer.update.isPending ? tc("saving") : tc("save")}
        </Button>
      </DialogFooter>
    </>
  )
}
