import { createClient } from "@/shared/api/supabase/server"
import { logError } from "@/shared/lib/utils/logger"
import { checkCSRF } from "@/shared/lib/utils/security"
import { NextRequest } from "next/server"
import {
  allowCall,
  answer,
  mikelConfigured,
  postToMikel,
} from "../../../mikel-webhook"

/**
 * POST /api/sales/jobs/:id/send: "Setujui & kirim" (after the person
 * confirmed). The job must be approved already; stamps send_requested_at
 * and asks Mikel (webhook job-send) to send its draft on Dribbble /
 * Behance exactly as written, then report sent / failed with
 * sales_update_job (leaving "approved" clears the stamp, trigger in
 * migrations/sales_job_send_search.sql). Read and written as the signed-in
 * user. Answers 202 { send_requested_at } or { error }.
 */

export const dynamic = "force-dynamic"

/** Asked this recently: Mikel is on it, asking again changes nothing. */
const WORKING_MS = 20 * 60 * 1000

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!checkCSRF(request)) return answer({ error: "bad_request" }, 403)
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return answer({ error: "bad_request" }, 400)
  const url = process.env.MIKEL_JOB_SEND_WEBHOOK_URL
  if (!mikelConfigured(url)) return answer({ error: "not_configured" }, 503)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return answer({ error: "unauthorized" }, 401)

  const { data: job } = await supabase
    .from("sales_jobs")
    .select("id, source, url, title, client_name, status, send_requested_at")
    .eq("id", id)
    .maybeSingle()
  if (!job) return answer({ error: "not_found" }, 404)
  if (job.status !== "approved") return answer({ error: "not_approved" }, 409)
  if (
    job.send_requested_at &&
    Date.now() - new Date(job.send_requested_at).getTime() < WORKING_MS
  )
    return answer({ send_requested_at: job.send_requested_at }, 202)
  if (!allowCall(`${user.id}:job-send`, 60))
    return answer({ error: "rate_limited" }, 429)

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle()
  const stamp = new Date().toISOString()
  const { error } = await supabase
    .from("sales_jobs")
    .update({ send_requested_at: stamp })
    .eq("id", id)
  if (error) {
    logError("Job send: stamp failed", error)
    return answer({ error: "upstream" }, 502)
  }
  const ok = await postToMikel(
    url,
    {
      job_id: job.id,
      source: job.source,
      url: job.url ?? "",
      title: job.title,
      client: job.client_name ?? "",
      requested_by: profile?.full_name || user.email || "tim",
    },
    "Job send",
  )
  if (!ok) {
    await supabase
      .from("sales_jobs")
      .update({ send_requested_at: null })
      .eq("id", id)
    return answer({ error: "upstream" }, 502)
  }
  return answer({ send_requested_at: stamp }, 202)
}
