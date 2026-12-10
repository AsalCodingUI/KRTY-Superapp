import { NextRequest } from "next/server"
import { askMikel } from "../../mikel"

/**
 * POST /api/sales/pitches/:id/research: Outreach's "Minta Mikel riset".
 * Mikel researches the company and writes the email (subject and body,
 * unless it was already sent); see ../../mikel.ts.
 */

export const dynamic = "force-dynamic"

export function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return askMikel(request, params, "research")
}
