"use client"

import { accessLevel } from "@/shared/config/access"
import { useUserProfile } from "@/shared/hooks/useUserProfile"
import { tauri } from "@/shared/lib/desktop-app"
import { useEffect } from "react"
import { inApp, preloadLead, syncLeads } from "../lib/desktop"
import { isPinned, useLeadSites, usePinnedChoices } from "../model/data"

/** Whose Leads sites this Mac holds (their sign-ins). */
const OWNER_KEY = "krty-leads-owner"

/**
 * Kretya Flow, for PMs and stakeholders: hands the app the studio's sites
 * and which stay loaded ("Selalu aktif", per device). The app loads those
 * in the background, one at a time, so their notifications and unread
 * counts come in without opening each first, and loads them again when
 * their page dies or they were closed; it closes views of sites that left
 * the list. Nothing in a browser (sites can't be embedded there).
 */
export function LeadsPreloader() {
  const { profile, authProfile } = useUserProfile()
  const allowed = Boolean(profile) && accessLevel(profile) !== "employee"
  const enabled = allowed && inApp()
  const { data: sites } = useLeadSites(enabled)
  const choices = usePinnedChoices()

  // Someone else signed in on this Mac (after the last person's session
  // ran out, without a sign-out): the sites signed in as them close and
  // lose their sign-ins first. The person signed in, not whom they view as.
  const userId = authProfile?.id
  useEffect(() => {
    if (!enabled || !userId) return
    let before: string | null = null
    try {
      before = localStorage.getItem(OWNER_KEY)
      localStorage.setItem(OWNER_KEY, userId)
    } catch {}
    if (before && before !== userId)
      void tauri()
        ?.core.invoke("leads_reset")
        .catch(() => {})
  }, [enabled, userId])

  useEffect(() => {
    if (!enabled || !sites) return
    let cancelled = false
    const list = sites.map((s) => ({
      id: s.id,
      url: s.url,
      name: s.name,
      pinned: isPinned(s, choices),
      separate: Boolean(s.separate),
    }))
    // A moment after the app opens (the page first).
    const timer = window.setTimeout(async () => {
      if (cancelled || (await syncLeads(list))) return
      // An app build before lead_sync: load the pinned ones as before,
      // skipping any that fails.
      for (const site of list) {
        if (cancelled) return
        if (!site.pinned) continue
        await preloadLead(site.id, site.url, site.separate)
        await new Promise((r) => setTimeout(r, 1500))
      }
    }, 3000)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [enabled, sites, choices])

  return null
}
