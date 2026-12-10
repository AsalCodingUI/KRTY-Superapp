"use client"

import { createClient } from "@/shared/api/supabase/client"
import { useRealtimeRefresh } from "@/shared/hooks/useRealtimeRefresh"
import type { MessageKey } from "@/shared/i18n/messages"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useMemo } from "react"

/**
 * Sales → Outreach (sales_pitches.sql): redesign pitches and the base email
 * template. The AI fills the hosting address through /api/mcp
 * (sales_update_pitch), so lists always refetch on opening.
 */

export const PITCH_STAGES = [
  "found",
  "redesign",
  "live",
  "sent",
  "replied",
  "closed",
] as const
export type PitchStage = (typeof PITCH_STAGES)[number]

export const PITCH_STAGE_LABEL: Record<PitchStage, MessageKey<"sales">> = {
  found: "pitchFound",
  redesign: "pitchRedesign",
  live: "pitchLive",
  sent: "pitchSent",
  replied: "pitchReplied",
  closed: "pitchClosed",
}

export type Pitch = {
  id: string
  company: string
  website_url: string | null
  contact_email: string | null
  slug: string
  repo_url: string | null
  preview_url: string | null
  stage: PitchStage
  email_subject: string | null
  email_body: string | null
  notes: string | null
  /** Mikel's look at the company (Markdown), from sales_add_pitch. */
  research: string | null
  /** Mikel was asked to research it (cleared when his research lands). */
  research_requested_at: string | null
  /** Mikel was asked to deploy it (cleared when preview_url or an error lands). */
  deploy_requested_at: string | null
  /** Why Mikel's last deploy failed. */
  deploy_error: string | null
  /** Who asked for the redesign: a name, since asks come from Discord too. */
  requested_by: string | null
  views: number
  last_viewed_at: string | null
  sent_at: string | null
  deal_id: string | null
  created_at: string
  updated_at: string
}

export type PitchPatch = Partial<
  Omit<Pitch, "id" | "views" | "last_viewed_at" | "deal_id" | "created_at">
>

export type EmailTemplate = { subject: string; body: string }

const COLUMNS =
  "id, company, website_url, contact_email, slug, repo_url, preview_url, stage, email_subject, email_body, notes, research, research_requested_at, deploy_requested_at, deploy_error, requested_by, views, last_viewed_at, sent_at, deal_id, created_at, updated_at"
const PITCHES = "sales_pitches" as never
const TEMPLATES = "sales_templates" as never
const TEMPLATE_KEY = "redesign_pitch"

export const pitchKeys = {
  list: ["sales", "pitches"] as const,
  template: ["sales", "template", TEMPLATE_KEY] as const,
}

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/

/** "PT Aracor Indonesia" → "pt-aracor-indonesia" (then trimmed to 40). */
export function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "")
}

/** The base template with this pitch's company, website and link. */
export function fillTemplate(
  template: EmailTemplate,
  values: { company: string; website: string; link: string },
): EmailTemplate {
  const fill = (text: string) =>
    text
      .replaceAll("{company}", values.company)
      .replaceAll("{website}", values.website || values.company)
      .replaceAll("{link}", values.link)
  return { subject: fill(template.subject), body: fill(template.body) }
}

function useSupabase() {
  return useMemo(() => createClient(), [])
}

export function usePitches() {
  const supabase = useSupabase()
  useRealtimeRefresh("sales-pitches", [
    { table: "sales_pitches", keys: () => [pitchKeys.list] },
  ])
  return useQuery({
    queryKey: pitchKeys.list,
    refetchOnMount: "always",
    // Opens of the link and the AI's deploys come in from outside.
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from(PITCHES)
        .select(COLUMNS)
        .order("updated_at", { ascending: false })
      if (error) throw error
      return (data ?? []) as unknown as Pitch[]
    },
  })
}

export function usePitchWriter(onError: () => void) {
  const supabase = useSupabase()
  const queryClient = useQueryClient()
  const setPitches = (fn: (pitches: Pitch[]) => Pitch[]) =>
    queryClient.setQueryData<Pitch[]>(pitchKeys.list, (prev) => fn(prev ?? []))
  const refetch = () =>
    queryClient.invalidateQueries({ queryKey: pitchKeys.list })
  // A sent or replied pitch makes or moves a deal (trigger).
  const refetchDeals = () =>
    queryClient.invalidateQueries({ queryKey: ["sales", "deals"] })

  const create = useMutation({
    mutationFn: async (input: PitchPatch) => {
      const { data, error } = await supabase
        .from(PITCHES)
        .insert(input as never)
        .select(COLUMNS)
        .single()
      if (error) throw error
      return data as unknown as Pitch
    },
    onSuccess: (pitch) => setPitches((pitches) => [pitch, ...pitches]),
  })

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: PitchPatch }) => {
      const { data, error } = await supabase
        .from(PITCHES)
        .update(patch as never)
        .eq("id" as never, id as never)
        .select(COLUMNS)
        .single()
      if (error) throw error
      return data as unknown as Pitch
    },
    onMutate: ({ id, patch }) =>
      setPitches((pitches) =>
        pitches.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      ),
    onSuccess: (pitch, { patch }) => {
      setPitches((pitches) =>
        pitches.map((p) => (p.id === pitch.id ? pitch : p)),
      )
      if (patch.stage) refetchDeals()
    },
    onError: () => {
      onError()
      refetch()
    },
  })

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from(PITCHES)
        .delete()
        .eq("id" as never, id as never)
      if (error) throw error
    },
    onMutate: (id) =>
      setPitches((pitches) => pitches.filter((p) => p.id !== id)),
    onError: () => {
      onError()
      refetch()
    },
  })

  return { create, update, remove }
}

export function useEmailTemplate() {
  const supabase = useSupabase()
  return useQuery({
    queryKey: pitchKeys.template,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await supabase
        .from(TEMPLATES)
        .select("subject, body")
        .eq("key" as never, TEMPLATE_KEY as never)
        .maybeSingle()
      if (error) throw error
      return (data ?? { subject: "", body: "" }) as EmailTemplate
    },
  })
}

export function useSaveEmailTemplate() {
  const supabase = useSupabase()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (template: EmailTemplate) => {
      const { error } = await supabase
        .from(TEMPLATES)
        .upsert({ key: TEMPLATE_KEY, ...template } as never)
      if (error) throw error
    },
    onSuccess: (_d, template) =>
      queryClient.setQueryData(pitchKeys.template, template),
  })
}

export type MikelError =
  | "no_website"
  | "no_repo"
  | "rate_limited"
  | "not_configured"
  | "upstream"

/** Asked this recently and no answer back yet: Mikel is on it. */
const WORKING_MS = 20 * 60 * 1000
const fresh = (iso: string | null) =>
  iso !== null && Date.now() - new Date(iso).getTime() < WORKING_MS
export const researchPending = (pitch: Pitch) =>
  fresh(pitch.research_requested_at)
export const deployPending = (pitch: Pitch) => fresh(pitch.deploy_requested_at)

/**
 * Asks Mikel (Hermes) through the server to research the pitch (research
 * + email) or to deploy its GitHub repo onto preview.kretyastudio.com.
 * His answer comes back through /api/mcp and the list's realtime refresh.
 * Rejects with a MikelError as the message.
 */
function useAskMikel(kind: "research" | "deploy") {
  const queryClient = useQueryClient()
  const key = `${kind}_requested_at` as const
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/sales/pitches/${id}/${kind}`, {
        method: "POST",
      }).catch(() => null)
      const body = (await res?.json().catch(() => null)) as
        | ({ error?: MikelError } & Partial<Record<typeof key, string>>)
        | null
      const stamp = body?.[key]
      if (!res?.ok || !stamp) throw new Error(body?.error ?? "upstream")
      return { id, stamp }
    },
    onSuccess: ({ id, stamp }) =>
      queryClient.setQueryData<Pitch[]>(pitchKeys.list, (prev) =>
        (prev ?? []).map((p) =>
          p.id === id
            ? {
                ...p,
                [key]: stamp,
                ...(kind === "deploy" ? { deploy_error: null } : {}),
              }
            : p,
        ),
      ),
  })
}

/** "Minta Mikel riset". */
export const useResearchPitch = () => useAskMikel("research")
/** "Deploy": the GitHub repo onto preview.kretyastudio.com/<slug>/. */
export const useDeployPitch = () => useAskMikel("deploy")
