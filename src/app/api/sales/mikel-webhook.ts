import { logError } from "@/shared/lib/utils/logger"
import { createHmac, randomUUID } from "node:crypto"
import { NextResponse } from "next/server"

/**
 * Asking Mikel (Hermes, profile `mikel`) for work through one of his
 * webhook routes: the JSON body signed with generic HMAC V2 (hex
 * HMAC-SHA256 of "<timestamp>.<body>", MIKEL_PITCH_WEBHOOK_SECRET, shared
 * by all his routes). He answers through /api/mcp.
 */
export async function postToMikel(
  url: string,
  payload: Record<string, unknown>,
  tag: string,
): Promise<boolean> {
  const secret = process.env.MIKEL_PITCH_WEBHOOK_SECRET
  if (!secret) return false
  const body = JSON.stringify(payload)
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
    logError(`${tag}: Mikel unreachable`, e)
    return null
  })
  if (sent && !sent.ok)
    logError(`${tag}: Mikel refused`, undefined, { status: sent.status })
  return Boolean(sent?.ok)
}

export const mikelConfigured = (url: string | undefined): url is string =>
  Boolean(url && process.env.MIKEL_PITCH_WEBHOOK_SECRET)

const usage = new Map<string, number[]>()

/** Counts one call under `key`; false when over `perHour`. */
export function allowCall(key: string, perHour: number) {
  const now = Date.now()
  const hits = (usage.get(key) ?? []).filter((t) => now - t < 3_600_000)
  if (hits.length >= perHour) {
    usage.set(key, hits)
    return false
  }
  usage.set(key, [...hits, now])
  return true
}

export const answer = (body: Record<string, unknown>, status: number) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  })
