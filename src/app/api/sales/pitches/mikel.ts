import { createClient } from "@/shared/api/supabase/server"
import { logError } from "@/shared/lib/utils/logger"
import { checkCSRF } from "@/shared/lib/utils/security"
import { createHmac, randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"

/**
 * Outreach asks Mikel (Hermes, profile `mikel`) to work on a pitch through
 * one of his webhook routes: `pitch-research` (research + email) or
 * `pitch-deploy` (build the GitHub repo onto preview.kretyastudio.com).
 * Stamps the pitch's `<kind>_requested_at`, then posts the job signed
 * with generic HMAC V2 (hex HMAC-SHA256 of "<timestamp>.<body>"). Mikel
 * answers through sales_update_pitch over /api/mcp, which clears the
 * stamp, and the app sees it through realtime. The pitch is read and
 * written as the signed-in user, so the Leads policies apply.
 *
 * Env: MIKEL_PITCH_WEBHOOK_URL / MIKEL_PITCH_DEPLOY_WEBHOOK_URL (inside the
 * server's Docker network) and MIKEL_PITCH_WEBHOOK_SECRET (both routes).
 *
 * Answers 202 { <kind>_requested_at } or { error } with
 * 400/401/403/404/429/502/503.
 */

export type MikelKind = "research" | "deploy"

type ErrorCode =
  | "bad_request"
  | "unauthorized"
  | "not_found"
  | "no_website"
  | "no_repo"
  | "rate_limited"
  | "not_configured"
  | "upstream"

type PitchRow = {
  id: string
  company: string
  website_url: string | null
  repo_url: string | null
  slug: string
  stage: string
  research_requested_at: string | null
  deploy_requested_at: string | null
}

const fail = (error: ErrorCode, status: number) =>
  NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  )

/** A request still this fresh is Mikel at work: asking again changes nothing. */
const WORKING_MS = 20 * 60 * 1000

const PER_HOUR = 20
const usage = new Map<string, number[]>()

/** Counts one call for the user and kind; false when over the limit. */
function allow(key: string) {
  const now = Date.now()
  const hits = (usage.get(key) ?? []).filter((t) => now - t < 3_600_000)
  if (hits.length >= PER_HOUR) {
    usage.set(key, hits)
    return false
  }
  usage.set(key, [...hits, now])
  return true
}

const KINDS = {
  research: {
    url: () => process.env.MIKEL_PITCH_WEBHOOK_URL,
    missing: (p: PitchRow) => (p.website_url ? null : ("no_website" as const)),
    payload: (p: PitchRow) => ({
      website_url: p.website_url,
      // The email stays as it is once it went out.
      write_email: p.stage !== "sent" && p.stage !== "replied" ? "ya" : "tidak",
    }),
    reset: {},
  },
  deploy: {
    url: () => process.env.MIKEL_PITCH_DEPLOY_WEBHOOK_URL,
    missing: (p: PitchRow) => (p.repo_url ? null : ("no_repo" as const)),
    payload: (p: PitchRow) => ({ repo_url: p.repo_url }),
    // A new try starts without the last one's failure.
    reset: { deploy_error: null },
  },
} satisfies Record<MikelKind, unknown>

export async function askMikel(
  request: NextRequest,
  params: Promise<{ id: string }>,
  kind: MikelKind,
) {
  if (!checkCSRF(request)) return fail("bad_request", 403)
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("bad_request", 400)

  const config = KINDS[kind]
  const url = config.url()
  const secret = process.env.MIKEL_PITCH_WEBHOOK_SECRET
  if (!url || !secret) return fail("not_configured", 503)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return fail("unauthorized", 401)

  const stampKey = `${kind}_requested_at` as const
  const { data } = await supabase
    .from("sales_pitches")
    .select(
      "id, company, website_url, repo_url, slug, stage, research_requested_at, deploy_requested_at",
    )
    .eq("id", id)
    .maybeSingle()
  const pitch = data as PitchRow | null
  if (!pitch) return fail("not_found", 404)
  const missing = config.missing(pitch)
  if (missing) return fail(missing, 400)
  const asked = pitch[stampKey]
  if (asked && Date.now() - new Date(asked).getTime() < WORKING_MS)
    return NextResponse.json(
      { [stampKey]: asked },
      { status: 202, headers: { "Cache-Control": "no-store" } },
    )
  if (!allow(`${user.id}:${kind}`)) return fail("rate_limited", 429)

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle()

  const stamp = new Date().toISOString()
  const { error } = await supabase
    .from("sales_pitches")
    .update({ [stampKey]: stamp, ...config.reset })
    .eq("id", id)
  if (error) {
    logError(`Pitch ${kind}: stamp failed`, error)
    return fail("upstream", 502)
  }

  const body = JSON.stringify({
    pitch_id: pitch.id,
    company: pitch.company,
    slug: pitch.slug,
    ...config.payload(pitch),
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
    logError(`Pitch ${kind}: Mikel unreachable`, e)
    return null
  })
  if (!sent?.ok) {
    if (sent)
      logError(`Pitch ${kind}: Mikel refused`, undefined, {
        status: sent.status,
      })
    // Not working on it after all: the button comes back.
    await supabase
      .from("sales_pitches")
      .update({ [stampKey]: null })
      .eq("id", id)
    return fail("upstream", 502)
  }

  return NextResponse.json(
    { [stampKey]: stamp },
    { status: 202, headers: { "Cache-Control": "no-store" } },
  )
}
