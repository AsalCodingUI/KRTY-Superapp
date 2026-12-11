import { createClient } from "@/shared/api/supabase/server"
import { logError } from "@/shared/lib/utils/logger"
import { checkCSRF } from "@/shared/lib/utils/security"
import { NextRequest } from "next/server"
import {
  allowCall,
  answer,
  mikelConfigured,
  postToMikel,
} from "../../mikel-webhook"

/**
 * POST /api/sales/jobs/search: "Cari job". Asks Mikel (webhook
 * job-search) to look for new jobs on Dribbble and Behance and add them
 * to Sales → Jobs; a row in sales_job_searches stands for the search
 * until he reports back (sales_job_search_done). One search at a time for
 * the studio: while one runs, asking again answers with it. Answers 202
 * { id, requested_at } or { error }.
 */

export const dynamic = "force-dynamic"

/** A search still unfinished after this long counts as over. */
const WORKING_MS = 30 * 60 * 1000

export async function POST(request: NextRequest) {
  if (!checkCSRF(request)) return answer({ error: "bad_request" }, 403)
  const url = process.env.MIKEL_JOB_SEARCH_WEBHOOK_URL
  if (!mikelConfigured(url)) return answer({ error: "not_configured" }, 503)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return answer({ error: "unauthorized" }, 401)

  const { data: running } = await supabase
    .from("sales_job_searches")
    .select("id, requested_at")
    .is("finished_at", null)
    .gt("requested_at", new Date(Date.now() - WORKING_MS).toISOString())
    .order("requested_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  if (running) return answer(running, 202)
  if (!allowCall(`${user.id}:job-search`, 6))
    return answer({ error: "rate_limited" }, 429)

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle()
  const { data: search, error } = await supabase
    .from("sales_job_searches")
    .insert({})
    .select("id, requested_at")
    .single()
  if (error || !search) {
    logError("Job search: insert failed", error)
    return answer({ error: "upstream" }, 502)
  }
  const ok = await postToMikel(
    url,
    {
      search_id: search.id,
      requested_by: profile?.full_name || user.email || "tim",
    },
    "Job search",
  )
  if (!ok) {
    await supabase.from("sales_job_searches").delete().eq("id", search.id)
    return answer({ error: "upstream" }, 502)
  }
  return answer(search, 202)
}
