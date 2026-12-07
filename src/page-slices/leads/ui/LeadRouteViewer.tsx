"use client"

import { useParams } from "next/navigation"
import { LeadViewer } from "./LeadViewer"

/**
 * The site of /leads/[id], held by the Leads layout rather than the page:
 * from one site to another it stays put (the page and its loading state
 * come and go with each move, and with them the sheet went white for a
 * moment between the two sites: a blink).
 */
export function LeadRouteViewer() {
  const { id } = useParams<{ id?: string }>()
  return id ? <LeadViewer id={id} /> : null
}
