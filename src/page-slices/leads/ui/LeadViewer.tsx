"use client"

import { EmptyState } from "@/components/empty-state"
import { useBreadcrumbs } from "@/components/page-breadcrumbs"
import { ProjectAvatar } from "@/components/project-avatar"
import { sheetFillClassName } from "@/components/split-pane"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { ArrowLeft, ArrowRight, Moon, RotateCw, X } from "@/components/icons"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { useT } from "@/shared/i18n/client"
import { RiExternalLinkLine, RiInboxLine } from "@/shared/ui/lucide-icons"
import { PrefetchLink } from "@/components/prefetch-link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  focusLead,
  hideLeads,
  holeLead,
  type Hole,
  inApp,
  leadState,
  onLeadState,
  type LeadState,
  navLead,
  showLead,
  sleepLead,
} from "../lib/desktop"
import { hostOf, useLeadSites, type LeadSite } from "../model/data"

/** Where an overlay lies (window px), with its corner, as the site's hole:
 *  its box, and the size it settles at when it's still zooming in (a
 *  transform scales the box, not its layout size). */
function holeOf(node: Element): Hole | null {
  const box = node.getBoundingClientRect()
  if (box.width === 0 || box.height === 0) return null
  const el = node as HTMLElement
  const w = Math.max(box.width, el.offsetWidth || 0)
  const h = Math.max(box.height, el.offsetHeight || 0)
  const cx = box.left + box.width / 2
  const cy = box.top + box.height / 2
  // The rounded panel: the element, or its first child (a positioner
  // around the popup).
  const radius = (e: Element | null) =>
    e ? parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0 : 0
  const r = radius(node) || radius(node.firstElementChild)
  return {
    x: Math.round(Math.min(box.left, cx - w / 2)),
    y: Math.round(Math.min(box.top, cy - h / 2)),
    width: Math.round(Math.max(box.width, w)),
    height: Math.round(Math.max(box.height, h)),
    radius: r,
  }
}

/** Small overlays the native view would cover (it's always on top of the
 *  page): it steps aside while one of them overlaps it, a picture of the
 *  site in its place. */
const OVERLAYS = [
  '[data-slot="tooltip-content"]',
  '[data-slot="popover-content"]',
  '[data-slot="dropdown-menu-content"]',
  '[data-slot="select-content"]',
  "[data-ctxmenu-popup]",
  '[role="menu"]',
  "[data-sonner-toast]",
].join(",")

/** Next.js's own (development only, in its shadow root): its badge, its
 *  menu, its toasts and error overlay. */
const DEV_TOOLS = [
  "[data-next-badge-root]",
  "[data-nextjs-toast]",
  "[data-nextjs-dialog-overlay]",
  '[role="dialog"]',
  '[role="menu"]',
].join(",")

/** What lies over the page: the overlays, and Next.js's (development). */
function overlayNodes(): Element[] {
  const nodes = [...document.querySelectorAll(OVERLAYS)]
  for (const portal of document.querySelectorAll("nextjs-portal"))
    if (portal.shadowRoot)
      nodes.push(...portal.shadowRoot.querySelectorAll(DEV_TOOLS))
  return nodes
}

/** Modals (⌘K, settings, confirms, the lightbox, any backdrop): the view
 *  goes at once and no picture stays under them (WebKit didn't blur it
 *  behind ⌘K's glass, and the site kept clicks until the picture came). */
const MODALS = [
  '[role="dialog"][aria-modal="true"]',
  '[data-slot="dialog-content"]',
  '[role="alertdialog"]',
  '[data-slot="dialog-overlay"]',
  '[data-slot="alert-dialog-overlay"]',
  '[data-slot="sheet-content"][data-side="bottom"]',
  '[data-slot="sheet-content"][data-side="top"]',
].join(",")

/** Side panels (notifications, right sheets, the docked panel): the site
 *  makes room beside them instead of stepping aside, still live (as a
 *  browser pane sits beside the chat in Claude's or ChatGPT's app). */
const SIDES = [
  '[data-slot="sheet-content"][data-side="left"]',
  '[data-slot="sheet-content"][data-side="right"]',
  '[data-slot="side-panel"]',
].join(",")

/**
 * One Leads site. In Kretya Flow the page sheet is left empty and the app
 * lays the site's own web view exactly over it (signed in, kept loaded
 * between visits); the view follows the sheet as it resizes and steps
 * aside for dialogs and menus. In a browser these sites refuse to be
 * framed, so the page offers to open it in a new tab.
 */
/** The site put away after its page goes, unless another site takes its
 *  place first (a tab to another site, the list refetched): the next one
 *  shows over it in one step (lead_show hides the rest), where hiding it
 *  first left the see-through page over nothing for a frame or two. Off
 *  Leads the page is white over it meanwhile. */
let putAway = 0

export function LeadViewer({
  id,
  fixed,
}: {
  id: string
  /** A site that isn't in the list (Password: the studio's vault). */
  fixed?: LeadSite
}) {
  const t = useT("leads")
  const list = useLeadSites(!fixed)
  const sites = fixed ? [fixed] : list.data
  const isLoading = !fixed && list.isLoading
  const isError = !fixed && list.isError
  const site = sites?.find((s) => s.id === id)
  // The tab is named after the site (not Kelola situs, the /leads row).
  useBreadcrumbs(site ? [{ label: site.name }] : [])
  const area = useRef<HTMLDivElement>(null)
  // null: not tried yet; false: a browser, or an app build without Leads.
  const [native, setNative] = useState<boolean | null>(null)

  useEffect(() => {
    if (!site) return
    if (!inApp()) {
      setNative(false)
      return
    }
    const el = area.current
    if (!el) return
    let frame = 0
    let gone = false
    // The first placement opens the site and hands it the keys; later
    // ones (a resize, a side panel) leave the focus where it is.
    let opened = false
    // A modal over the page: the view is put away until it's gone.
    let covered = false
    // Where tooltips and menus lie over the site (window px): the site is
    // cut open there and the page shows through, the site live around
    // them. Hiding it for a picture of it instead blinked every time.
    let holes: Hole[] = []
    let holesKey = "[]"
    // The room side panels take from the site's left and right (px).
    let carve = { left: 0, right: 0 }
    const place = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(async () => {
        if (covered || gone) return
        const area = el.getBoundingClientRect()
        const r = {
          left: area.left + carve.left,
          top: area.top,
          width: Math.max(1, area.width - carve.left - carve.right),
          height: area.height,
        }
        // The sheet's corner: its wrapper's radius (a squircle there, so a
        // touch less on macOS's continuous curve). The left corners round
        // too when the panel is folded (the view starts at the sheet's
        // edge then).
        const sheet = el.closest("[data-paper]")?.parentElement
        const sheetBox = sheet?.getBoundingClientRect()
        const css = sheet
          ? parseFloat(getComputedStyle(sheet).borderTopRightRadius) || 0
          : 0
        const squircle =
          typeof CSS !== "undefined" && CSS.supports("corner-shape", "squircle")
        // The chrome's tint leaves the site's place (see globals.css).
        const chrome = el.closest<HTMLElement>('[data-slot="sidebar-wrapper"]')
        if (chrome) {
          // Its fill as the page paints it (tint, alpha, gradient), for
          // the layer that paints it around the site: read with that rule
          // off for a moment (data-lead-probe).
          // No transition meanwhile: it would read a colour halfway.
          const transition = chrome.style.transition
          chrome.style.transition = "none"
          chrome.setAttribute("data-lead-probe", "")
          const fill = getComputedStyle(chrome)
          const color = fill.backgroundColor
          const image = fill.backgroundImage
          chrome.removeAttribute("data-lead-probe")
          void chrome.offsetWidth
          chrome.style.transition = transition
          chrome.style.setProperty("--lead-chrome-color", color)
          chrome.style.setProperty("--lead-chrome-image", image)
          const at = chrome.getBoundingClientRect()
          chrome.style.setProperty("--lead-x", `${r.left - at.left}px`)
          chrome.style.setProperty("--lead-y", `${r.top - at.top}px`)
          chrome.style.setProperty("--lead-w", `${r.width}px`)
          chrome.style.setProperty("--lead-h", `${r.height}px`)
        }
        window.clearTimeout(putAway)
        const focus = !opened
        opened = true
        const shown = await showLead(site.id, site.url, site.name, {
          x: r.left,
          y: r.top,
          width: r.width,
          height: r.height,
          radius: squircle ? css / 1.53 : css,
          roundLeft:
            carve.left > 0 ||
            (sheetBox ? Math.abs(r.left - sheetBox.left) < 2 : false),
          focus,
          separate: Boolean(site.separate),
        })
        if (!gone) setNative(shown)
        if (shown && !gone) {
          // Cut before the view was made (or moved): again, now it's
          // there; and measured again now the sheet has its size.
          if (holes.length) void holeLead(site.id, holes)
          recheck()
        }
      })
    }
    const sizes = new ResizeObserver(place)
    sizes.observe(el)
    window.addEventListener("resize", place)
    // A short window scrolls the page: the view follows the sheet.
    document.addEventListener("scroll", place, true)
    let check = 0
    const recheck = () => {
      cancelAnimationFrame(check)
      check = requestAnimationFrame(() => {
        // A modal anywhere: the view goes now, no picture.
        if (document.querySelector(MODALS)) {
          if (!covered) {
            covered = true
            // The sheet's white back while the site is away.
            el.setAttribute("data-lead-covered", "")
            void hideLeads()
          }
          return
        }
        // Only what lies over the site (a tooltip by the rail, a menu in
        // the sidebar don't).
        const box = el.getBoundingClientRect()
        // Side panels over it: the site makes room beside them (a gap of
        // 8px), unless that leaves it too narrow to use.
        const room = { left: 0, right: 0 }
        for (const node of document.querySelectorAll(SIDES)) {
          const o = node.getBoundingClientRect()
          if (o.width === 0 || o.right <= box.left || o.left >= box.right)
            continue
          if (o.left - box.left < box.right - o.right)
            room.left = Math.max(room.left, o.right + 8 - box.left)
          else room.right = Math.max(room.right, box.right - o.left + 8)
        }
        if (box.width - room.left - room.right < 240) {
          room.left = 0
          room.right = 0
        }
        if (room.left !== carve.left || room.right !== carve.right) {
          carve = room
          place()
        }
        const left = box.left + carve.left
        const right = box.right - carve.right
        if (covered) {
          // The modal is gone: the view comes back.
          covered = false
          el.removeAttribute("data-lead-covered")
          place()
        }
        const next: Hole[] = []
        for (const node of overlayNodes()) {
          const hole = holeOf(node)
          if (
            hole &&
            hole.x + hole.width > left &&
            hole.x < right &&
            hole.y + hole.height > box.top &&
            hole.y < box.bottom
          )
            next.push(hole)
        }
        const key = JSON.stringify(next)
        if (key === holesKey) return
        holes = next
        holesKey = key
        void holeLead(site.id, next).then((cut) => {
          // An app build before holes: the site steps aside meanwhile.
          if (cut || gone || covered) return
          if (next.length) void hideLeads()
          else place()
        })
        // Mid-animation (a tooltip zooming in) it's measured again once
        // it has settled.
        if (next.length) window.setTimeout(recheck, 180)
      })
    }
    const overlays = new MutationObserver((records) => {
      // A style change only moves what's there (a popover repositioning,
      // a panel sliding): with nothing over the site it's an animation
      // elsewhere on the page, every frame, so it isn't measured. New
      // overlays come as added nodes or data-open.
      if (
        !holes.length &&
        !carve.left &&
        !carve.right &&
        records.every((r) => r.attributeName === "style")
      )
        return
      recheck()
    })
    // A panel sliding in is measured again once it has arrived (mid-slide
    // it's 1.5rem short, and the site was laid over its edge).
    document.addEventListener("transitionend", recheck, true)
    document.addEventListener("animationend", recheck, true)
    // Opened, closed or moved (popovers reposition through style).
    overlays.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-open", "data-closed", "style"],
    })
    // Back from a hidden window (closed to the menu bar, another Space).
    const back = () => {
      if (document.visibilityState === "visible") place()
    }
    window.addEventListener("focus", place)
    document.addEventListener("visibilitychange", back)
    // The page holding the window's focus still gets the mouse moves over
    // the site (AppKit sends them to the focused view), and the site no
    // hover: hand the focus over as soon as the mouse is on the site.
    let handed = 0
    const onMove = (e: MouseEvent) => {
      if (covered) return
      const box = el.getBoundingClientRect()
      const left = box.left + carve.left
      const right = box.right - carve.right
      const inside =
        e.clientX >= left &&
        e.clientX <= right &&
        e.clientY >= box.top &&
        e.clientY <= box.bottom
      // Over a tooltip or menu cut into the site: the page keeps it.
      const onHole = holes.some(
        (h) =>
          e.clientX >= h.x &&
          e.clientX <= h.x + h.width &&
          e.clientY >= h.y &&
          e.clientY <= h.y + h.height,
      )
      if (inside && !onHole && performance.now() - handed > 300) {
        handed = performance.now()
        void focusLead(site.id)
      }
    }
    document.addEventListener("mousemove", onMove)
    place()
    // What's over it already (Next.js's badge in development).
    recheck()
    return () => {
      gone = true
      cancelAnimationFrame(frame)
      cancelAnimationFrame(check)
      sizes.disconnect()
      overlays.disconnect()
      document.removeEventListener("transitionend", recheck, true)
      document.removeEventListener("animationend", recheck, true)
      window.removeEventListener("resize", place)
      document.removeEventListener("scroll", place, true)
      window.removeEventListener("focus", place)
      document.removeEventListener("visibilitychange", back)
      document.removeEventListener("mousemove", onMove)
      if (holes.length) void holeLead(site.id, [])
      window.clearTimeout(putAway)
      putAway = window.setTimeout(() => void hideLeads(), 150)
    }
  }, [site])

  if (isLoading || (!site && !isError && !sites))
    return (
      <div className="flex justify-center py-16">
        <Spinner className="size-6" />
      </div>
    )
  if (!site)
    return (
      <EmptyState
        icon={<RiInboxLine className="size-5" />}
        title={isError ? t("loadFailed") : t("notFound")}
      />
    )

  if (native === false) {
    // In Kretya Flow, but a build before Leads (it can't show the site).
    const oldApp = inApp()
    return (
      // A browser: the site opens in a tab of its own.
      <div
        data-sheet-fill=""
        className={cn(sheetFillClassName, "relative flex min-h-[520px]")}
      >
        <div className="m-auto flex max-w-sm flex-col items-center gap-4 p-6 text-center">
          <ProjectAvatar id={site.id} name={site.name} className="size-12" />
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-medium">
              {oldApp ? t("oldAppTitle") : t("webTitle")}
            </h2>
            <p className="text-muted-foreground text-meta">
              {oldApp
                ? t("oldAppDesc", { name: site.name })
                : t("webDesc", { name: site.name })}
            </p>
          </div>
          {oldApp ? (
            // The app, from before Leads: update it (the site in the
            // browser meanwhile).
            <div className="flex flex-wrap justify-center gap-2">
              {/* Setelan app: the check, the download and Restart. */}
              <Button
                nativeButton={false}
                render={<PrefetchLink href="/settings/app" />}
              >
                {t("oldAppUpdate")}
              </Button>
              <Button
                variant="outline"
                nativeButton={false}
                render={<a href={site.url} target="_blank" rel="noreferrer" />}
              >
                <RiExternalLinkLine data-icon="inline-start" />
                {t("oldAppBrowser")}
              </Button>
            </div>
          ) : (
            <Button
              nativeButton={false}
              render={<a href={site.url} target="_blank" rel="noreferrer" />}
            >
              <RiExternalLinkLine data-icon="inline-start" />
              {t("webOpen", { name: site.name })}
            </Button>
          )}
          <span className="text-tertiary-foreground text-meta">
            {hostOf(site.url)}
          </span>
        </div>
      </div>
    )
  }

  return (
    // The sheet, edge to edge: a browser pane (Claude's / ChatGPT's): the
    // site's own toolbar on the page, the site's view under it.
    <div
      data-sheet-fill=""
      className={cn(sheetFillClassName, "flex min-h-[520px] flex-col")}
    >
      <LeadToolbar id={site.id} fallback={site.url} />
      <div
        ref={area}
        // The site's view lies over this, flush with the panel's hairline:
        // the panel's resize grip keeps to the panel's side (globals.css).
        data-lead-view={native ? "" : undefined}
        className="relative flex min-h-0 flex-1"
        // Nothing moving under the view: a spinner here repainted the
        // page every frame behind the site.
      />
    </div>
  )
}

/** The site's toolbar (a browser pane's): back, forward, reload, where it
 *  is, open in the browser. On the page, above the view, so its tooltips
 *  never fall over the site. */
function LeadToolbar({ id, fallback }: { id: string; fallback: string }) {
  const t = useT("leads")
  const router = useRouter()
  const [state, setState] = useState<LeadState | null>(null)
  // Read once, then the site's own reports (address, title, loading)
  // keep it current: nothing runs while the site sits still.
  useEffect(() => {
    let alive = true
    void leadState(id).then((now) => {
      if (alive && now) setState(now)
    })
    const off = onLeadState((from, now) => {
      if (from === id) setState(now)
    })
    return () => {
      alive = false
      off()
    }
  }, [id])
  const url = state?.url || fallback
  let shown = url
  try {
    const u = new URL(url)
    shown =
      u.hostname.replace(/^www\./, "") + (u.pathname === "/" ? "" : u.pathname)
  } catch {}
  const loading = state?.loading ?? false
  const button = (
    label: string,
    action: "back" | "forward" | "reload" | "stop",
    icon: React.ReactNode,
    disabled = false,
  ) => (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            disabled={disabled}
            className="text-muted-foreground hover:text-foreground"
            onClick={() => void navLead(id, action)}
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
  return (
    <div
      data-lead-toolbar=""
      className="border-border relative flex h-11 shrink-0 items-center gap-1.5 border-b px-2"
    >
      {button(t("back"), "back", <ArrowLeft />, state ? !state.back : false)}
      {button(
        t("forward"),
        "forward",
        <ArrowRight />,
        state ? !state.forward : false,
      )}
      {loading
        ? button(t("stop"), "stop", <X />)
        : button(t("reload"), "reload", <RotateCw />)}
      <span className="text-muted-foreground text-meta min-w-0 flex-1 truncate px-1.5">
        {shown}
      </span>
      {/* Asleep: closed (its memory back) until it's opened again; the
          page goes to the list meanwhile. */}
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("sleep")}
              className="text-muted-foreground hover:text-foreground"
              onClick={() => {
                void sleepLead(id)
                router.push("/leads")
              }}
            />
          }
        >
          <Moon />
        </TooltipTrigger>
        <TooltipContent side="top">{t("sleep")}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("openInBrowser")}
              className="text-muted-foreground hover:text-foreground"
              nativeButton={false}
              render={<a href={url} target="_blank" rel="noreferrer" />}
            />
          }
        >
          <RiExternalLinkLine />
        </TooltipTrigger>
        <TooltipContent side="top">{t("openInBrowser")}</TooltipContent>
      </Tooltip>
      {/* Loading: a thin bar along the toolbar's bottom edge (static: no
          motion in WebKit). */}
      {loading && (
        <span
          aria-hidden
          className="bg-primary/60 absolute inset-x-0 -bottom-px h-0.5"
        />
      )}
    </div>
  )
}
