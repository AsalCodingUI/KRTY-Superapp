import * as AppIcons from "@/components/icons"
import * as OurSet from "@/components/icons/set"
import type { ComponentType, ReactNode } from "react"
import { UNTITLED_BASE } from "./untitled-base"

type Glyph = ComponentType<{ className?: string }> & { ours?: boolean }

const asGlyph = (value: unknown) =>
  (typeof value === "object" && value !== null && "$$typeof" in value) ||
  typeof value === "function"
    ? (value as Glyph)
    : null

const CLASS =
  "size-6 transition-opacity duration-150 group-hover/tile:opacity-0"

/**
 * Our redrawn icons, drawn here on the server and keyed by the name of
 * the Untitled glyph they replace: the app's own icons first (what it
 * really shows), then the rest of our set (named after the glyph it
 * redraws). Done on the server so this page's use of the whole set
 * doesn't put every icon in every page's JS (the client build keeps an
 * export everywhere once one page uses it).
 */
export function oursByUntitledName(): Record<string, ReactNode> {
  const ours: Record<string, ReactNode> = {}
  for (const [name, Base] of Object.entries(UNTITLED_BASE)) {
    const app = asGlyph((AppIcons as Record<string, unknown>)[name])
    const base = (Base as { displayName?: string }).displayName
    if (app?.ours && base && !(base in ours)) {
      const Icon = app
      ours[base] = <Icon className={CLASS} />
    }
  }
  for (const [name, value] of Object.entries(
    OurSet as Record<string, unknown>,
  )) {
    const Icon = asGlyph(value)
    if (Icon && !(name in ours)) ours[name] = <Icon className={CLASS} />
  }
  return ours
}
