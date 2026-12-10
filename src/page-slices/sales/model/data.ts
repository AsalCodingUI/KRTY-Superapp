"use client"

import type { BadgeVariant } from "@/components/ui/badge"
import { createClient } from "@/shared/api/supabase/client"
import { useRealtimeRefresh } from "@/shared/hooks/useRealtimeRefresh"
import type { MessageKey } from "@/shared/i18n/messages"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useMemo } from "react"

/**
 * Sales (sales.sql; PMs and stakeholders under RLS): the deal pipeline and
 * the jobs Mikel (Hermes) adds through /api/mcp. Writes are optimistic; a
 * failed one refetches.
 */

type SalesKey = MessageKey<"sales">

export const DEAL_STAGES = [
  "prospect",
  "contacted",
  "replied",
  "won",
  "lost",
] as const
export type DealStage = (typeof DEAL_STAGES)[number]

export const STAGE_LABEL: Record<DealStage, SalesKey> = {
  prospect: "stageProspect",
  contacted: "stageContacted",
  replied: "stageReplied",
  won: "stageWon",
  lost: "stageLost",
}

export const DEAL_SOURCES = [
  "dribbble",
  "behance",
  "outreach",
  "email",
  "referral",
  "website",
  "other",
] as const
export type DealSource = (typeof DEAL_SOURCES)[number]

export const SOURCE_LABEL: Record<DealSource, SalesKey> = {
  dribbble: "sourceDribbble",
  behance: "sourceBehance",
  outreach: "sourceOutreach",
  email: "sourceEmail",
  referral: "sourceReferral",
  website: "sourceWebsite",
  other: "sourceOther",
}

/** Where a deal or job came from, told apart at a glance: Dribbble pink,
 *  Behance blue (their own colours), our Outreach the brand accent. */
export const SOURCE_BADGE: Record<DealSource, BadgeVariant> = {
  dribbble: "pink",
  behance: "info",
  outreach: "default",
  email: "secondary",
  referral: "secondary",
  website: "secondary",
  other: "secondary",
}

export type Deal = {
  id: string
  title: string
  company: string | null
  contact_name: string | null
  source: DealSource
  stage: DealStage
  value: number | null
  currency: string
  url: string | null
  notes: string | null
  next_step_at: string | null
  updated_at: string
}

export type DealInput = Omit<Deal, "id" | "updated_at">

export type JobStatus = "new" | "approved" | "sent" | "skipped" | "failed"
export type JobSource = "dribbble" | "behance" | "other"
export type JobKind = "job" | "message" | "follow_up"
export type JobFit = "high" | "medium" | "low"

export const KIND_LABEL: Record<JobKind, SalesKey> = {
  job: "kindJob",
  message: "kindMessage",
  follow_up: "kindFollowUp",
}

export const FIT_LABEL: Record<JobFit, SalesKey> = {
  high: "fitHigh",
  medium: "fitMedium",
  low: "fitLow",
}

export type Job = {
  id: string
  source: JobSource
  kind: JobKind
  url: string | null
  title: string
  client_name: string | null
  budget: string | null
  posted_at: string | null
  /** Mikel's write-up: Markdown in "## " sections (see JobBrief). */
  summary: string | null
  /** The listing word for word, as posted. */
  original_text: string | null
  fit: JobFit | null
  draft: string | null
  status: JobStatus
  status_note: string | null
  found_by: string
  approved_at: string | null
  sent_at: string | null
  deal_id: string | null
  created_at: string
}

export type JobPatch = Partial<Pick<Job, "status" | "draft">>

const DEAL_COLUMNS =
  "id, title, company, contact_name, source, stage, value, currency, url, notes, next_step_at, updated_at"
const JOB_COLUMNS =
  "id, source, kind, url, title, client_name, budget, posted_at, summary, original_text, fit, draft, status, status_note, found_by, approved_at, sent_at, deal_id, created_at"

export const salesKeys = {
  deals: ["sales", "deals"] as const,
  jobs: ["sales", "jobs"] as const,
}

const DEALS = "sales_deals" as never
const JOBS = "sales_jobs" as never

function useSupabase() {
  return useMemo(() => createClient(), [])
}

export function useDeals() {
  const supabase = useSupabase()
  // Mikel and teammates change deals from elsewhere: refresh when they do.
  useRealtimeRefresh("sales-deals", [
    { table: "sales_deals", keys: () => [salesKeys.deals] },
  ])
  return useQuery({
    queryKey: salesKeys.deals,
    // The cache (kept between visits) shows at once; Mikel changes deals
    // from outside the app, so always check again on opening.
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await supabase
        .from(DEALS)
        .select(DEAL_COLUMNS)
        .order("updated_at", { ascending: false })
      if (error) throw error
      return (data ?? []) as unknown as Deal[]
    },
  })
}

export function useDealWriter(onError: () => void) {
  const supabase = useSupabase()
  const queryClient = useQueryClient()
  const setDeals = (fn: (deals: Deal[]) => Deal[]) =>
    queryClient.setQueryData<Deal[]>(salesKeys.deals, (prev) => fn(prev ?? []))
  const refetch = () => {
    onError()
    queryClient.invalidateQueries({ queryKey: salesKeys.deals })
  }

  const save = useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: DealInput }) => {
      const query = id
        ? supabase
            .from(DEALS)
            .update(input as never)
            .eq("id" as never, id as never)
        : supabase.from(DEALS).insert(input as never)
      const { data, error } = await query.select(DEAL_COLUMNS).single()
      if (error) throw error
      return data as unknown as Deal
    },
    onSuccess: (deal, { id }) =>
      setDeals((deals) =>
        id ? deals.map((d) => (d.id === id ? deal : d)) : [deal, ...deals],
      ),
  })

  /** Drag to another column: moves at once, goes back if saving fails. */
  const move = useMutation({
    mutationFn: async ({ id, stage }: { id: string; stage: DealStage }) => {
      const { error } = await supabase
        .from(DEALS)
        .update({ stage } as never)
        .eq("id" as never, id as never)
      if (error) throw error
    },
    onMutate: ({ id, stage }) =>
      setDeals((deals) =>
        deals.map((d) => (d.id === id ? { ...d, stage } : d)),
      ),
    onError: refetch,
  })

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from(DEALS)
        .delete()
        .eq("id" as never, id as never)
      if (error) throw error
    },
    onMutate: (id) => setDeals((deals) => deals.filter((d) => d.id !== id)),
    onError: refetch,
  })

  return { save, move, remove }
}

export function useJobs() {
  const supabase = useSupabase()
  useRealtimeRefresh("sales-jobs", [
    { table: "sales_jobs", keys: () => [salesKeys.jobs] },
  ])
  return useQuery({
    queryKey: salesKeys.jobs,
    // Mikel adds jobs while the page is open, and between visits.
    refetchInterval: 60_000,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await supabase
        .from(JOBS)
        .select(JOB_COLUMNS)
        .order("created_at", { ascending: false })
        .limit(500)
      if (error) throw error
      return (data ?? []) as unknown as Job[]
    },
  })
}

export function useJobWriter(onError: () => void) {
  const supabase = useSupabase()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: JobPatch }) => {
      const { data, error } = await supabase
        .from(JOBS)
        .update(patch as never)
        .eq("id" as never, id as never)
        .select(JOB_COLUMNS)
        .single()
      if (error) throw error
      return data as unknown as Job
    },
    onMutate: ({ id, patch }) =>
      queryClient.setQueryData<Job[]>(salesKeys.jobs, (jobs) =>
        jobs?.map((j) => (j.id === id ? { ...j, ...patch } : j)),
      ),
    // The trigger fills approved_at / sent_at; keep the saved row.
    onSuccess: (job) =>
      queryClient.setQueryData<Job[]>(salesKeys.jobs, (jobs) =>
        jobs?.map((j) => (j.id === job.id ? job : j)),
      ),
    onError: () => {
      onError()
      queryClient.invalidateQueries({ queryKey: salesKeys.jobs })
    },
  })
}
