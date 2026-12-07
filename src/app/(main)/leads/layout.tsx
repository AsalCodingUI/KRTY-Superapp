import { LeadRouteViewer } from "@/page-slices/leads/ui/LeadRouteViewer"
import { RouteMessages } from "@/shared/i18n/route-messages"

/** This route's own strings (shared/i18n/scopes.ts ROUTE_NAMESPACES). A
 *  site (/leads/[id]) is shown here, not by its page: it stays put from
 *  one site to the next (LeadRouteViewer). */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <RouteMessages namespaces={["leads"]}>
      {children}
      <LeadRouteViewer />
    </RouteMessages>
  )
}
