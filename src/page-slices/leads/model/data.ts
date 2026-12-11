"use client"

import { createClient } from "@/shared/api/supabase/client"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useSyncExternalStore } from "react"

/** A row of lead_sources (migrations/lead_sources.sql,
 *  lead_sources_per_person.sql): each person's own list of sites. */
export type LeadSite = {
  id: string
  name: string
  url: string
  position: number
  /** One of BUILT_IN (no table yet): read-only. */
  builtIn?: boolean
  /** A second (third …) site on the same host, another account there: the
   *  Mac app gives it its own cookies and storage (Profil terpisah). */
  separate?: boolean
}

export const LEAD_SITES_KEY = ["lead-sites"] as const

const supabase = () => createClient()

/**
 * The first sites as the migration seeds them, shown read-only until
 * lead_sources exists (a deploy before the migration, or a local test).
 */
const BUILT_IN: LeadSite[] = [
  ["builtin-gmail", "Gmail", "https://mail.google.com/mail/"],
  ["builtin-telegram", "Telegram", "https://web.telegram.org/a/"],
  ["builtin-dribbble", "Dribbble", "https://dribbble.com/"],
  ["builtin-behance", "Behance", "https://www.behance.net/"],
].map(([id, name, url], i) => ({
  id,
  name,
  url,
  position: i + 1,
  builtIn: true,
}))

/** Postgres' "no such table" (42P01) or PostgREST's (PGRST205). */
const missingTable = (error: { code?: string } | null) =>
  error?.code === "42P01" || error?.code === "PGRST205"

async function fetchSites(): Promise<LeadSite[]> {
  const { data, error } = await supabase()
    .from("lead_sources")
    .select("id, name, url, position, created_at")
    .order("position")
    .order("created_at")
  if (missingTable(error)) return BUILT_IN
  if (error) throw error
  // Someone new to Leads: their list starts with the default sites.
  if (!data?.length) {
    const { data: seeded, error: seedError } = await supabase()
      .from("lead_sources")
      .insert(
        BUILT_IN.map(({ name, url, position }) => ({ name, url, position })),
      )
      .select("id, name, url, position, created_at")
    if (seedError) throw seedError
    return withProfiles(
      ((seeded ?? []) as (LeadSite & { created_at: string })[]).sort(
        (a, b) => a.position - b.position,
      ),
    )
  }
  return withProfiles((data ?? []) as (LeadSite & { created_at: string })[])
}

/**
 * The oldest site on each host keeps the shared sign-ins (so those added
 * before stay signed in); every later one on that host is `separate`.
 * By age, not position: reordering never swaps whose cookies are whose.
 */
function withProfiles(
  sites: (LeadSite & { created_at: string })[],
): LeadSite[] {
  const first = new Map<string, LeadSite & { created_at: string }>()
  for (const site of sites) {
    const host = hostOf(site.url)
    const held = first.get(host)
    if (!held || site.created_at < held.created_at) first.set(host, site)
  }
  return sites.map(({ created_at: _created, ...site }) => ({
    ...site,
    separate: first.get(hostOf(site.url))?.id !== site.id,
  }))
}

/** The signed-in person's sites (the Leads panel and Kelola situs). */
export function useLeadSites(enabled = true) {
  return useQuery({
    queryKey: LEAD_SITES_KEY,
    queryFn: fetchSites,
    enabled,
    staleTime: 60_000,
  })
}

/** https:// only (the app shows nothing else), trimmed. */
export function normalizeUrl(raw: string): string | null {
  const value = raw.trim()
  const withScheme = /^[a-z]+:\/\//i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(withScheme)
    return url.protocol === "https:" && url.hostname.includes(".")
      ? url.toString()
      : null
  } catch {
    return null
  }
}

/** The host, for a subtitle (mail.google.com). */
export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}

export function useLeadWriter() {
  const queryClient = useQueryClient()
  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: LEAD_SITES_KEY }),
    [queryClient],
  )
  const run = async (op: PromiseLike<{ error: unknown }>) => {
    const { error } = await op
    await refresh()
    if (error) throw error
  }
  return {
    add: (name: string, url: string, position: number) =>
      run(
        supabase()
          .from("lead_sources")
          .insert({ name: name.trim(), url, position }),
      ),
    update: (id: string, name: string, url: string) =>
      run(
        supabase()
          .from("lead_sources")
          .update({ name: name.trim(), url })
          .eq("id", id),
      ),
    remove: (id: string) =>
      run(supabase().from("lead_sources").delete().eq("id", id)),
    /** The panel's order: `ids` top to bottom (shown at once). */
    reorder: async (ids: string[]) => {
      queryClient.setQueryData<LeadSite[]>(LEAD_SITES_KEY, (prev) =>
        prev
          ? ids
              .map((id, i) => {
                const site = prev.find((s) => s.id === id)
                return site && { ...site, position: i + 1 }
              })
              .filter((s): s is LeadSite => Boolean(s))
          : prev,
      )
      const results = await Promise.all(
        ids.map((id, i) =>
          supabase()
            .from("lead_sources")
            .update({ position: i + 1 })
            .eq("id", id),
        ),
      )
      await refresh()
      const failed = results.find((r) => r.error)
      if (failed) throw failed.error
    },
  }
}

/**
 * "Selalu aktif": the sites Kretya Flow keeps loaded in the background on
 * this Mac (their notifications and unread counts always come in, and they
 * load again when their page dies). The others load when opened and close
 * after a while unseen, to spare memory. Each person's choice on this
 * device; until they choose, the inboxes and the studio's portfolios.
 */
const PINNED_KEY = "krty-leads-pinned"
const PINNED_EVENT = "krty-leads-pinned"
const PINNED_BY_DEFAULT = [
  /(^|\.)mail\.google\.com$/,
  /hostinger\./,
  /(^|\.)dribbble\.com$/,
  /(^|\.)behance\.net$/,
]

function readPinned(): Record<string, boolean> {
  try {
    const v = JSON.parse(localStorage.getItem(PINNED_KEY) ?? "{}")
    return v && typeof v === "object" ? v : {}
  } catch {
    return {}
  }
}

let pinnedRaw: string | null = null
let pinnedCache: Record<string, boolean> = {}
function pinnedSnapshot() {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(PINNED_KEY)
  } catch {}
  if (raw !== pinnedRaw) {
    pinnedRaw = raw
    pinnedCache = readPinned()
  }
  return pinnedCache
}

function subscribePinned(cb: () => void) {
  window.addEventListener(PINNED_EVENT, cb)
  window.addEventListener("storage", cb)
  return () => {
    window.removeEventListener(PINNED_EVENT, cb)
    window.removeEventListener("storage", cb)
  }
}

/** Whether `site` stays loaded, given this device's choices. */
export function isPinned(
  site: Pick<LeadSite, "id" | "url">,
  choices: Record<string, boolean>,
) {
  const chosen = choices[site.id]
  if (typeof chosen === "boolean") return chosen
  const host = hostOf(site.url)
  return PINNED_BY_DEFAULT.some((re) => re.test(host))
}

export function setPinned(id: string, pinned: boolean) {
  try {
    localStorage.setItem(
      PINNED_KEY,
      JSON.stringify({ ...readPinned(), [id]: pinned }),
    )
  } catch {}
  window.dispatchEvent(new Event(PINNED_EVENT))
}

/** This device's "Selalu aktif" choices (live). */
const NO_CHOICES: Record<string, boolean> = {}
export function usePinnedChoices() {
  return useSyncExternalStore(subscribePinned, pinnedSnapshot, () => NO_CHOICES)
}
