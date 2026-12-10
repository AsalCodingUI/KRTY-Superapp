import { createClient } from "@/shared/api/supabase/server"
import { logError } from "@/shared/lib/utils/logger"
import { checkCSRF } from "@/shared/lib/utils/security"
import { createHmac, randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/sales/pitches/:id/research: Outreach's "Minta Mikel riset".
 * Mikel researches the company and writes the email (subject and body,
 * unless it was already sent). Stamps the pitch's research_requested_at and asks Mikel (Hermes, profile
 * `mikel`) through his webhook route `pitch-research` to research the
 * company in his browser; he saves the brief with sales_update_pitch over
 * /api/mcp, which clears the stamp (migrations/sales_pitch_research_request.sql)
 * and reaches the app through realtime. The pitch is read and written as
 * the signed-in user, so the Leads policies apply.
 *
 * Env: MIKEL_PITCH_WEBHOOK_URL (inside the server's Docker network),
 * MIKEL_PITCH_WEBHOOK_SECRET (the route's HMAC secret, generic V2:
 * hex HMAC-SHA256 of "<timestamp>.<body>").
 *
 * Answers 202 { research_requested_at } or { error } with
 * 400/401/403/404/429/502/503.
 */

export const dynamic = "force-dynamic"

type ErrorCode =
  | "bad_request"
  | "unauthorized"
  | "not_found"
  | "no_website"
  | "rate_limited"
  | "not_configured"
  | "upstream"

const fail = (error: ErrorCode, status: number) =>
  NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  )

/** A request still this fresh is Mikel at work: asking again changes nothing. */
const WORKING_MS = 20 * 60 * 1000

const PER_HOUR = 20
const usage = new Map<string, number[]>()

/** Counts one call for the user; false when they're over the limit. */
function allow(userId: string) {
  const now = Date.now()
  const hits = (usage.get(userId) ?? []).filter((t) => now - t < 3_600_000)
  if (hits.length >= PER_HOUR) {
    usage.set(userId, hits)
    return false
  }
  usage.set(userId, [...hits, now])
  return true
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!checkCSRF(request)) return fail("bad_request", 403)
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("bad_request", 400)

  const url = process.env.MIKEL_PITCH_WEBHOOK_URL
  const secret = process.env.MIKEL_PITCH_WEBHOOK_SECRET
  if (!url || !secret) return fail("not_configured", 503)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return fail("unauthorized", 401)

  const { data: pitch } = await supabase
    .from("sales_pitches")
    .select("id, company, website_url, slug, stage, research_requested_at")
    .eq("id", id)
    .maybeSingle()
  if (!pitch) return fail("not_found", 404)
  if (!pitch.website_url) return fail("no_website", 400)
  if (
    pitch.research_requested_at &&
    Date.now() - new Date(pitch.research_requested_at).getTime() < WORKING_MS
  )
    return NextResponse.json(
      { research_requested_at: pitch.research_requested_at },
      { status: 202, headers: { "Cache-Control": "no-store" } },
    )
  if (!allow(user.id)) return fail("rate_limited", 429)

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle()

  const { data: stamped, error } = await supabase
    .from("sales_pitches")
    .update({ research_requested_at: new Date().toISOString() })
    .eq("id", id)
    .select("research_requested_at")
    .single()
  if (error || !stamped) {
    logError("Pitch research: stamp failed", error)
    return fail("upstream", 502)
  }

  const body = JSON.stringify({
    pitch_id: pitch.id,
    company: pitch.company,
    website_url: pitch.website_url,
    slug: pitch.slug,
    // The email stays as it is once it went out.
    write_email:
      pitch.stage !== "sent" && pitch.stage !== "replied" ? "ya" : "tidak",
    requested_by: profile?.full_name || user.email || "tim",
  })
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex")
  const sent = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Webhook-Timestamp": timestamp,
      "X-Webhook-Signature-V2": signature,
      "X-Request-ID": randomUUID(),
    },
    body,
    signal: AbortSignal.timeout(15_000),
  }).catch((e: unknown) => {
    logError("Pitch research: Mikel unreachable", e)
    return null
  })
  if (!sent?.ok) {
    if (sent)
      logError("Pitch research: Mikel refused", undefined, {
        status: sent.status,
      })
    // Not working on it after all: the button comes back.
    await supabase
      .from("sales_pitches")
      .update({ research_requested_at: null })
      .eq("id", id)
    return fail("upstream", 502)
  }

  return NextResponse.json(stamped, {
    status: 202,
    headers: { "Cache-Control": "no-store" },
  })
}
