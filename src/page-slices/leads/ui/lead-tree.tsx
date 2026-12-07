"use client"

import type { NavMainItem } from "@/components/nav-main"
import { Moon } from "@/components/icons"
import { ProjectAvatar } from "@/components/project-avatar"
import { cn } from "@/lib/utils"
import { useT } from "@/shared/i18n/client"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import {
  hideLeads,
  inApp,
  leadState,
  onLeadState,
  sleepLead,
  unreadOf,
  useSleepingLeads,
} from "../lib/desktop"
import { useLeadSites } from "../model/data"

export const leadHref = (id: string) => `/leads/${id}`

/** The sites the Leads panel lists, as sidebar rows
 *  with a colored letter tile like a project's. */
export function useLeadTree(enabled: boolean): NavMainItem[] {
  const pathname = usePathname()
  const router = useRouter()
  const t = useT("leads")
  const { data } = useLeadSites(enabled)
  // Put to sleep (closed until opened): its tile fades.
  const asleep = useSleepingLeads(enabled)
  // A reload (or a new sign-in) leaves the app's native site view where
  // it was, over whatever page loads: put it away once on load (a site's
  // page shows it again).
  useEffect(() => {
    void hideLeads()
  }, [])
  // Unread counts from the sites' titles (Gmail's "Inbox (3)", Telegram's
  // "(12)"): read once, then as the sites report their titles.
  const [unread, setUnread] = useState<Record<string, number>>({})
  useEffect(() => {
    if (!enabled || !inApp() || !data?.length) return
    let alive = true
    const set = (id: string, count: number) =>
      setUnread((prev) =>
        prev[id] === count ? prev : { ...prev, [id]: count },
      )
    for (const site of data)
      void leadState(site.id).then((state) => {
        if (alive && state) set(site.id, unreadOf(state.title))
      })
    const off = onLeadState((id, state) => set(id, unreadOf(state.title)))
    return () => {
      alive = false
      off()
    }
  }, [enabled, data])
  return useMemo(
    () =>
      (data ?? []).map((site) => ({
        title: site.name,
        url: leadHref(site.id),
        icon: (
          <ProjectAvatar
            id={site.id}
            name={site.name}
            className={cn("size-3.5", asleep.has(site.id) && "opacity-40")}
          />
        ),
        isActive: pathname === leadHref(site.id),
        badge: unread[site.id] || undefined,
        menu: inApp()
          ? () =>
              asleep.has(site.id)
                ? null // Asleep: Buka wakes it.
                : [
                    {
                      id: "lead-sleep",
                      label: t("sleep"),
                      icon: Moon,
                      hint: t("sleepHint"),
                      onSelect: () => {
                        void sleepLead(site.id)
                        if (pathname === leadHref(site.id))
                          router.push("/leads")
                      },
                    },
                  ]
          : undefined,
      })),
    [data, pathname, unread, asleep, t, router],
  )
}
