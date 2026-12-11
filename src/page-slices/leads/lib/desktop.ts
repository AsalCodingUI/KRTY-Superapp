"use client"

import { tauri } from "@/shared/lib/desktop-app"
import { useEffect, useState } from "react"

/**
 * Kretya Flow's lead web views (desktop/src-tauri/src/leads.rs): each site a
 * native web view laid over the page sheet. Outside the app (a browser, or
 * an app build before Leads) these do nothing.
 */
export const inApp = () => Boolean(tauri())

/** Shows `id` over `rect` (CSS pixels from the window's top left). True
 *  when the app did; false outside it or in a build without Leads. */
export async function showLead(
  id: string,
  url: string,
  name: string,
  rect: {
    x: number
    y: number
    width: number
    height: number
    /** The sheet's corner radius (px), and whether the left corners too. */
    radius?: number
    roundLeft?: boolean
    /** Hand the site the window's focus (keys go to it). Only when it's
     *  opened; a placement update (resize, a side panel) leaves the focus
     *  where it is. */
    focus?: boolean
    /** Its own cookies (a second account on that site). */
    separate?: boolean
  },
): Promise<boolean> {
  const t = tauri()
  if (!t) return false
  try {
    await t.core.invoke("lead_show", {
      id,
      url,
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      radius: rect.radius ?? 0,
      roundLeft: rect.roundLeft ?? false,
      name,
      focus: rect.focus ?? false,
      separate: rect.separate ?? false,
    })
    return true
  } catch {
    return false
  }
}

export async function hideLeads() {
  try {
    await tauri()?.core.invoke("lead_hide")
  } catch {}
}

/** Loads a site in the background (hidden): its notifications and unread
 *  count are live before it's opened. False outside the app or in a
 *  build without it. */
export async function preloadLead(id: string, url: string, separate = false) {
  try {
    await tauri()?.core.invoke("lead_preload", { id, url, separate })
    return true
  } catch {
    return false
  }
}

/**
 * The app's list of sites and which stay loaded ("Selalu aktif"): a pinned
 * site loads in the background and comes back when its page dies or it was
 * closed; the others load when opened and close after a while unseen.
 * Views of sites no longer in `sites` close. False in a build without it.
 */
export async function syncLeads(
  sites: {
    id: string
    url: string
    name: string
    pinned: boolean
    separate: boolean
  }[],
) {
  try {
    await tauri()?.core.invoke("lead_sync", { sites })
    return true
  } catch {
    return false
  }
}

export async function closeLead(id: string) {
  try {
    await tauri()?.core.invoke("lead_close", { id })
  } catch {}
}

/** Puts a site to sleep: its view closes (memory back; still signed in)
 *  and it isn't loaded again, "Selalu aktif" or not, until it's opened. */
export async function sleepLead(id: string) {
  try {
    await tauri()?.core.invoke("lead_sleep", { id })
  } catch {}
}

/** The sites asleep now; [] outside the app or in a build without it. */
export async function sleepingLeads(): Promise<string[]> {
  try {
    return ((await tauri()?.core.invoke("lead_sleeping")) as string[]) ?? []
  } catch {
    return []
  }
}

/** Which sites are asleep, kept current by the app (`lead-sleep`). */
export function useSleepingLeads(enabled = true): Set<string> {
  const [asleep, setAsleep] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    if (!enabled || !inApp()) return
    let alive = true
    void sleepingLeads().then((ids) => {
      if (alive) setAsleep(new Set(ids))
    })
    const off = listen<{ id: string; asleep: boolean }>("lead-sleep", (e) =>
      setAsleep((prev) => {
        if (prev.has(e.id) === e.asleep) return prev
        const next = new Set(prev)
        if (e.asleep) next.add(e.id)
        else next.delete(e.id)
        return next
      }),
    )
    return () => {
      alive = false
      off()
    }
  }, [enabled])
  return asleep
}

/** A tooltip or menu over the site (window px, its corner radius). */
export type Hole = {
  x: number
  y: number
  width: number
  height: number
  radius: number
}

/** Cuts the site open where tooltips and menus lie over it (the page
 *  shows through, and takes the mouse there); [] closes it again. False
 *  in an app build without it. */
export async function holeLead(id: string, holes: Hole[]) {
  try {
    await tauri()?.core.invoke("lead_holes", { id, holes })
    return true
  } catch {
    return false
  }
}

/** The shown site takes the window's focus (hover and keys without a
 *  click). */
export async function focusLead(id: string) {
  try {
    await tauri()?.core.invoke("lead_focus", { id })
  } catch {}
}

/** A picture of the site as it is now (an object URL to a JPEG), to show
 *  in its place while it's hidden for an overlay; null when unavailable. */
export async function snapshotLead(id: string): Promise<string | null> {
  const t = tauri()
  if (!t) return null
  try {
    const bytes = (await t.core.invoke("lead_snapshot", { id })) as
      | ArrayBuffer
      | number[]
    const buffer =
      bytes instanceof ArrayBuffer ? bytes : new Uint8Array(bytes).buffer
    return URL.createObjectURL(new Blob([buffer], { type: "image/jpeg" }))
  } catch {
    return null
  }
}

/** The site's own back / forward / reload. */
export async function navLead(
  id: string,
  action: "back" | "forward" | "reload" | "stop",
) {
  try {
    await tauri()?.core.invoke("lead_nav", { id, action })
  } catch {}
}

/** What a site's toolbar shows: where it is, its title, whether it can
 *  go back / forward, whether it's loading. */
export type LeadState = {
  url: string | null
  title: string | null
  back: boolean
  forward: boolean
  loading: boolean
}

/** A site's state now (null outside the app or before its view is made). */
export async function leadState(id: string): Promise<LeadState | null> {
  const t = tauri()
  if (!t) return null
  try {
    return (await t.core.invoke("lead_state", { id })) as LeadState
  } catch {
    return null
  }
}

/** The unread count a site puts in its title, or 0: a leading "(12)"
 *  (Telegram, WhatsApp, Discord), the inbox's "Inbox (3)" (Gmail, mail
 *  apps). Not any other "(2)": an open email's subject can hold one. */
export function unreadOf(title: string | null | undefined): number {
  if (!title) return 0
  const m =
    title.match(/^\s*\((\d[\d.,]*)\)/) ??
    title.match(/(?:inbox|kotak masuk|pesan masuk)\s*\((\d[\d.,]*)\)/i)
  return m ? Number(m[1].replace(/[.,]/g, "")) || 0 : 0
}

/** Every site's state as it changes (the app pushes it: no polling). */
export function onLeadState(
  cb: (id: string, state: LeadState) => void,
): () => void {
  return listen<{ id: string; state: LeadState }>("lead-state", (p) =>
    cb(p.id, p.state),
  )
}

/** An app event's payloads until the returned function is called. */
function listen<T>(name: string, cb: (payload: T) => void): () => void {
  const on = (
    window as unknown as {
      __TAURI__?: {
        event?: {
          listen: (
            name: string,
            handler: (e: { payload: T }) => void,
          ) => Promise<() => void>
        }
      }
    }
  ).__TAURI__?.event?.listen
  if (!on) return () => {}
  let off: (() => void) | null = null
  let gone = false
  void on(name, (e) => cb(e.payload)).then((unlisten) => {
    if (gone) unlisten()
    else off = unlisten
  })
  return () => {
    gone = true
    off?.()
  }
}
