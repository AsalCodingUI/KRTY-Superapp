import { NextRequest } from "next/server"
import { askMikel } from "../../mikel"

/**
 * POST /api/sales/pitches/:id/deploy: Outreach's "Deploy". Mikel builds
 * the pitch's GitHub repo and uploads it to
 * preview.kretyastudio.com/<slug>/, then saves preview_url (or
 * deploy_error); see ../../mikel.ts.
 */

export const dynamic = "force-dynamic"

export function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return askMikel(request, params, "deploy")
}
