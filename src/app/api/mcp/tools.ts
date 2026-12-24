import type { SupabaseClient } from "@supabase/supabase-js"
import { getEventTypeDefinition } from "@/widgets/event-calendar/lib/event-color-registry"
import type { TokenAuth } from "@/shared/api/api-token"

/**
 * The tools Kretya's MCP server offers (/api/mcp). Each runs with the
 * token owner's database session (their RLS): what they can't see or do in
 * the app, they can't here either. `write` tools need a write token.
 */

type Args = Record<string, unknown>
type Ctx = { db: SupabaseClient; auth: TokenAuth }

export type Tool = {
  name: string
  description: string
  inputSchema: {
    type: "object"
    properties: Record<string, unknown>
    required?: string[]
  }
  write?: boolean
  run: (args: Args, ctx: Ctx) => Promise<unknown>
}

export class ToolError extends Error {}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "")
const opt = (v: unknown) => str(v) || undefined
const num = (v: unknown, fallback: number, max: number) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : fallback
}
const strings = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []
const need = (value: string, name: string) => {
  if (!value) throw new ToolError(`"${name}" is required`)
  return value
}
const isoDate = (v: string, name: string) => {
  if (!v) return undefined
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) throw new ToolError(`"${name}" is not a date`)
  return d
}
const today = () => new Date().toISOString().slice(0, 10)

async function rows<T>(
  query: PromiseLike<{ data: T | null; error: { message: string } | null }>,
) {
  const { data, error } = await query
  if (error) throw new ToolError(error.message)
  return data
}

// "paused" only works on the KPI board (Side Task).
const TASK_STATUSES = ["todo", "in_progress", "paused", "review", "done"]
const PRIORITIES = ["none", "high", "urgent"]
const EVENT_TYPES = ["Event", "Internal", "Personal", "Task"]

export const TOOLS: Tool[] = [
  {
    name: "whoami",
    description: "Who this token acts as (name, email, access, token scope).",
    inputSchema: { type: "object", properties: {} },
    run: async (_a, { auth }) => ({
      id: auth.profileId,
      name: auth.name,
      email: auth.email,
      access: "stakeholder",
      scope: auth.scope,
    }),
  },
  {
    name: "list_people",
    description:
      "Everyone at the studio: id, name, job title, role, email. Use the ids for assignees.",
    inputSchema: { type: "object", properties: {} },
    run: async (_a, { db }) =>
      rows(
        db
          .from("profiles")
          .select("id, full_name, job_title, role, email")
          .order("full_name"),
      ),
  },
  {
    name: "list_projects",
    description:
      "Projects (newest first) with status, stage, dates and client. Filter by status or a name search.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", description: "e.g. active, completed" },
        search: { type: "string", description: "Part of the project name" },
        limit: { type: "number", description: "Default 50, max 200" },
      },
    },
    run: async (a, { db }) => {
      let q = db
        .from("projects")
        .select(
          "id, name, status, stage, start_date, end_date, client_name, quarter_id",
        )
        .order("start_date", { ascending: false })
        .limit(num(a.limit, 50, 200))
      if (str(a.status)) q = q.eq("status", str(a.status))
      if (str(a.search)) q = q.ilike("name", `%${str(a.search)}%`)
      return rows(q)
    },
  },
  {
    name: "list_tasks",
    description:
      "Project tasks with their project, status, priority, due date and assignees. Filter by project, assignee (or mine), status, or overdue.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string" },
        assignee_id: {
          type: "string",
          description: "A person's id (list_people)",
        },
        mine: { type: "boolean", description: "Only tasks assigned to me" },
        status: { type: "string", enum: TASK_STATUSES },
        overdue: {
          type: "boolean",
          description: "Not done and due before today",
        },
        limit: { type: "number", description: "Default 100, max 300" },
      },
    },
    run: async (a, { db, auth }) => {
      let q = db
        .from("project_tasks")
        .select(
          "id, title, status, priority, due_date, assignee_ids, parent_id, project:projects(id, name)",
        )
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(num(a.limit, 100, 300))
      if (str(a.project_id)) q = q.eq("project_id", str(a.project_id))
      const who = a.mine === true ? auth.profileId : str(a.assignee_id)
      if (who) q = q.contains("assignee_ids", [who])
      if (str(a.status)) q = q.eq("status", str(a.status))
      if (a.overdue === true)
        q = q.neq("status", "done").lt("due_date", today())
      return rows(q)
    },
  },
  {
    name: "create_task",
    description:
      "Create a task in a project (at the end of its column). Returns the new task.",
    write: true,
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string" },
        title: { type: "string" },
        description: { type: "string" },
        assignee_ids: { type: "array", items: { type: "string" } },
        due_date: { type: "string", description: "YYYY-MM-DD" },
        status: { type: "string", enum: TASK_STATUSES },
        priority: { type: "string", enum: PRIORITIES },
        parent_id: { type: "string", description: "Make it a subtask" },
      },
      required: ["project_id", "title"],
    },
    run: async (a, { db, auth }) => {
      const project_id = need(str(a.project_id), "project_id")
      const title = need(str(a.title), "title").slice(0, 500)
      const status = TASK_STATUSES.includes(str(a.status))
        ? str(a.status)
        : "todo"
      const last = await rows(
        db
          .from("project_tasks")
          .select("position")
          .eq("project_id", project_id)
          .eq("status", status)
          .not("position", "is", null)
          .order("position", { ascending: false })
          .limit(1),
      )
      const position = ((last?.[0]?.position as number | undefined) ?? 0) + 1
      return rows(
        db
          .from("project_tasks")
          .insert({
            project_id,
            title,
            description: opt(a.description) ?? null,
            assignee_ids: strings(a.assignee_ids),
            due_date: opt(a.due_date) ?? null,
            status,
            priority: PRIORITIES.includes(str(a.priority))
              ? str(a.priority)
              : null,
            parent_id: opt(a.parent_id) ?? null,
            position,
            created_by: auth.profileId,
          })
          .select(
            "id, title, status, priority, due_date, assignee_ids, project_id",
          )
          .single(),
      )
    },
  },
  {
    name: "update_task",
    description:
      "Change a task: status (todo, in_progress, paused, review, done; paused only on the Side Task board), title, description, due date, priority or assignees.",
    write: true,
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        status: { type: "string", enum: TASK_STATUSES },
        title: { type: "string" },
        description: { type: "string" },
        due_date: {
          type: "string",
          description: "YYYY-MM-DD, or empty to clear",
        },
        priority: { type: "string", enum: PRIORITIES },
        assignee_ids: { type: "array", items: { type: "string" } },
      },
      required: ["id"],
    },
    run: async (a, { db }) => {
      const id = need(str(a.id), "id")
      const patch: Record<string, unknown> = {}
      if (TASK_STATUSES.includes(str(a.status))) {
        patch.status = str(a.status)
        patch.done = str(a.status) === "done"
        patch.completed_at =
          str(a.status) === "done" ? new Date().toISOString() : null
      }
      if (str(a.title)) patch.title = str(a.title).slice(0, 500)
      if (typeof a.description === "string") patch.description = a.description
      if (typeof a.due_date === "string")
        patch.due_date = str(a.due_date) || null
      if (PRIORITIES.includes(str(a.priority))) patch.priority = str(a.priority)
      if (Array.isArray(a.assignee_ids))
        patch.assignee_ids = strings(a.assignee_ids)
      if (!Object.keys(patch).length) throw new ToolError("Nothing to change")
      const data = await rows(
        db
          .from("project_tasks")
          .update(patch)
          .eq("id", id)
          .select("id, title, status, priority, due_date, assignee_ids"),
      )
      if (!data?.length)
        throw new ToolError("Task not found (or not yours to change)")
      return data[0]
    },
  },
  {
    name: "list_calendar_events",
    description:
      "Calendar events between two dates (default: the next 7 days), with type, time, location.",
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string", description: "ISO date or datetime" },
        to: { type: "string", description: "ISO date or datetime" },
      },
    },
    run: async (a, { db }) => {
      const from = isoDate(str(a.from), "from") ?? new Date()
      const to =
        isoDate(str(a.to), "to") ?? new Date(from.getTime() + 7 * 86_400_000)
      return rows(
        db
          .from("calendar_events")
          .select(
            "id, title, description, start_at, end_at, all_day, event_type, location, meeting_url, organizer",
          )
          .lt("start_at", to.toISOString())
          .gt("end_at", from.toISOString())
          .order("start_at")
          .limit(300),
      )
    },
  },
  {
    name: "create_calendar_event",
    description:
      "Add an event to the studio calendar. Times are ISO datetimes with a timezone (Asia/Jakarta is +07:00).",
    write: true,
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        start: { type: "string" },
        end: { type: "string" },
        type: {
          type: "string",
          enum: EVENT_TYPES,
          description: "Default Event",
        },
        all_day: { type: "boolean" },
        description: { type: "string" },
        location: { type: "string" },
        meeting_url: { type: "string" },
      },
      required: ["title", "start", "end"],
    },
    run: async (a, { db, auth }) => {
      const title = need(str(a.title), "title")
      const start = isoDate(need(str(a.start), "start"), "start")!
      const end = isoDate(need(str(a.end), "end"), "end")!
      if (end <= start) throw new ToolError('"end" must be after "start"')
      const type = EVENT_TYPES.includes(str(a.type)) ? str(a.type) : "Event"
      return rows(
        db
          .from("calendar_events")
          .insert({
            title,
            start_at: start.toISOString(),
            end_at: end.toISOString(),
            all_day: a.all_day === true,
            event_type: type,
            color: getEventTypeDefinition(type)?.color ?? "blue",
            description: opt(a.description) ?? null,
            location: opt(a.location) ?? null,
            meeting_url: opt(a.meeting_url) ?? null,
            user_id: auth.profileId,
          })
          .select("id, title, start_at, end_at, event_type")
          .single(),
      )
    },
  },
  {
    name: "list_leave_requests",
    description:
      "Leave / WFH requests with the person, dates, type, reason and status. Default: pending ones.",
    inputSchema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["pending", "approved", "rejected", "all"],
        },
        from: {
          type: "string",
          description: "Only requests ending on/after (YYYY-MM-DD)",
        },
        to: {
          type: "string",
          description: "Only requests starting on/before (YYYY-MM-DD)",
        },
        limit: { type: "number", description: "Default 50, max 200" },
      },
    },
    run: async (a, { db }) => {
      let q = db
        .from("leave_requests")
        .select(
          "id, start_date, end_date, leave_type, reason, status, review_note, created_at, person:profiles(id, full_name)",
        )
        .order("start_date", { ascending: true })
        .limit(num(a.limit, 50, 200))
      const status = str(a.status) || "pending"
      if (status !== "all") q = q.eq("status", status)
      if (str(a.from)) q = q.gte("end_date", str(a.from))
      if (str(a.to)) q = q.lte("start_date", str(a.to))
      return rows(q)
    },
  },
  {
    name: "review_leave_request",
    description:
      "Approve or reject a pending leave request (a rejection can carry a note).",
    write: true,
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        decision: { type: "string", enum: ["approve", "reject"] },
        note: { type: "string" },
      },
      required: ["id", "decision"],
    },
    run: async (a, { db }) => {
      const id = Number(a.id)
      if (!Number.isInteger(id)) throw new ToolError('"id" is required')
      const approve = str(a.decision) === "approve"
      if (!approve && str(a.decision) !== "reject")
        throw new ToolError('"decision" is approve or reject')
      const data = await rows(
        db
          .from("leave_requests")
          .update({
            status: approve ? "approved" : "rejected",
            review_note: approve ? null : (opt(a.note) ?? null),
          })
          .eq("id", id)
          .eq("status", "pending")
          .select("id, status"),
      )
      if (!data?.length)
        throw new ToolError(
          "Not a pending request (already decided, or not found)",
        )
      return data[0]
    },
  },
  {
    name: "attendance",
    description:
      "Who clocked in on a day (default today), when, and whether they're still working.",
    inputSchema: {
      type: "object",
      properties: { date: { type: "string", description: "YYYY-MM-DD" } },
    },
    run: async (a, { db }) =>
      rows(
        db
          .from("attendance_logs")
          .select(
            "date, clock_in, clock_out, is_break, break_total, status, notes, person:profiles(id, full_name)",
          )
          .eq("date", str(a.date) || today())
          .order("clock_in"),
      ),
  },
  {
    name: "search_wiki",
    description:
      "Find Kretya Wiki pages by title (empty query: the most recently edited).",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string" }, limit: { type: "number" } },
    },
    run: async (a, { db }) => {
      let q = db
        .from("wiki_pages")
        .select("id, title, parent_id, kind, updated_at")
        .order("updated_at", { ascending: false })
        .limit(num(a.limit, 25, 100))
      if (str(a.query)) q = q.ilike("title", `%${str(a.query)}%`)
      return rows(q)
    },
  },
  {
    name: "read_wiki_page",
    description: "A wiki page's title and body (Markdown), with its subpages.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
    run: async (a, { db }) => {
      const id = need(str(a.id), "id")
      const page = await rows(
        db
          .from("wiki_pages")
          .select("id, title, body, kind, schema, props, locked, updated_at")
          .eq("id", id)
          .maybeSingle(),
      )
      if (!page) throw new ToolError("Page not found")
      const subpages = await rows(
        db
          .from("wiki_pages")
          .select("id, title, props")
          .eq("parent_id", id)
          .order("position"),
      )
      return { ...(page as Record<string, unknown>), subpages }
    },
  },
  {
    name: "create_wiki_page",
    description:
      "Write a new wiki page (Markdown body), at the top or under a page.",
    write: true,
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        body: { type: "string", description: "Markdown" },
        parent_id: { type: "string" },
      },
      required: ["title"],
    },
    run: async (a, { db }) => {
      const parent_id = opt(a.parent_id) ?? null
      // After its siblings, as the app's + Halaman baru.
      let last = db
        .from("wiki_pages")
        .select("position")
        .order("position", { ascending: false })
        .limit(1)
      last = parent_id
        ? last.eq("parent_id", parent_id)
        : last.is("parent_id", null)
      const top = await rows(last)
      return rows(
        db
          .from("wiki_pages")
          .insert({
            title: need(str(a.title), "title").slice(0, 200),
            body: typeof a.body === "string" ? a.body.slice(0, 200_000) : "",
            parent_id,
            position: ((top?.[0]?.position as number | undefined) ?? 0) + 1,
          })
          .select("id, title")
          .single(),
      )
    },
  },
  {
    name: "list_notifications",
    description: "My notifications, newest first.",
    inputSchema: {
      type: "object",
      properties: {
        unread_only: { type: "boolean" },
        limit: { type: "number", description: "Default 30, max 100" },
      },
    },
    run: async (a, { db, auth }) => {
      let q = db
        .from("notifications")
        .select("id, title, message, type, link, is_read, created_at")
        .eq("user_id", auth.profileId)
        .order("created_at", { ascending: false })
        .limit(num(a.limit, 30, 100))
      if (a.unread_only === true) q = q.eq("is_read", false)
      return rows(q)
    },
  },
]

const JOB_SOURCES = ["dribbble", "behance", "other"]
const JOB_KINDS = ["job", "message", "follow_up"]
const JOB_FITS = ["high", "medium", "low"]
const DEAL_SOURCES = [
  "dribbble",
  "behance",
  "outreach",
  "email",
  "referral",
  "website",
  "other",
]
const DEAL_STAGES = ["prospect", "contacted", "replied", "won", "lost"]
const PITCH_STAGES = ["found", "redesign", "live", "sent", "replied", "closed"]
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/
/** "PT Aracor Indonesia" → "pt-aracor-indonesia" (as the app's slugify). */
const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "")
const JOB_COLUMNS =
  "id, source, kind, external_id, url, title, client_name, budget, posted_at, summary, original_text, fit, draft, status, status_note, approved_at, sent_at, deal_id, created_at"

const oneOf = (v: unknown, allowed: string[], name: string) => {
  const s = str(v)
  if (s && !allowed.includes(s))
    throw new ToolError(`"${name}" must be one of: ${allowed.join(", ")}`)
  return s || undefined
}
const clip = (v: unknown, max: number) => opt(v)?.slice(0, max)

/** Buttons and labels a page scrape drags in around a listing ("Share",
 *  "Apply for this position", "Save Job"…): whole lines only, so text in
 *  the brief itself is never touched. */
const PAGE_CHROME =
  /^(share|post|copy|copy link|save|save job|saved|report|report job|apply|apply now|apply for this (position|job)|apply on [\w. ]+|visit website|sign in|log in|sign up|follow|message|contact|back|more|show more|see more|read more|ends in \d+ days?)$/i

function listingText(v: unknown) {
  const text = clip(v, 20000)
  if (!text) return null
  const kept = text
    .split("\n")
    .filter((line) => !PAGE_CHROME.test(line.trim()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  return kept || null
}

/**
 * Sales (PMs and stakeholders): the jobs an agent finds on Dribbble and
 * Behance, with a summary and a draft reply that a person approves in the
 * app (Sales → Jobs); the agent then sends the approved ones and marks them
 * sent (a sent job becomes a deal in "contacted"). And the pipeline itself.
 */
function SALES_TOOLS(): Tool[] {
  return [
    {
      name: "sales_add_jobs",
      description:
        "Add jobs or messages found on Dribbble / Behance to Sales → Jobs, each with a summary (Markdown: facts, inferences, unknowns) and a draft reply for a person to review. Pass external_id (the site's job or thread id) so a job isn't added twice: one already there is updated while it's still new, and left alone once someone has acted on it. Nothing is sent: people approve drafts in the app, then sales_list_jobs (status approved) gives you what to send.",
      write: true,
      inputSchema: {
        type: "object",
        properties: {
          jobs: {
            type: "array",
            description: "Up to 50",
            items: {
              type: "object",
              properties: {
                source: { type: "string", enum: JOB_SOURCES },
                kind: { type: "string", enum: JOB_KINDS },
                external_id: { type: "string" },
                url: { type: "string" },
                title: { type: "string" },
                client_name: { type: "string" },
                budget: { type: "string", description: 'e.g. "$500–1k"' },
                posted_at: { type: "string", description: "ISO date" },
                summary: {
                  type: "string",
                  description:
                    'Markdown, in Indonesian, in "## " sections (Inti brief, Kenapa cocok or Kenapa tidak ada draft, Risiko, Perlu dari tim)',
                },
                original_text: {
                  type: "string",
                  description:
                    "The brief as the client wrote it, word for word: title, description, requirements, budget. Not the page around it (buttons, nav, share/apply/save links, sidebar facts)",
                },
                fit: { type: "string", enum: JOB_FITS },
                draft: { type: "string", description: "The reply to send" },
              },
              required: ["source", "title"],
            },
          },
        },
        required: ["jobs"],
      },
      run: async (a, { db }) => {
        const jobs = Array.isArray(a.jobs) ? a.jobs.slice(0, 50) : []
        if (!jobs.length) throw new ToolError('"jobs" is empty')
        const out: { title: string; id?: string; result: string }[] = []
        for (const raw of jobs as Args[]) {
          const row = {
            source: oneOf(raw.source, JOB_SOURCES, "source") ?? "other",
            kind: oneOf(raw.kind, JOB_KINDS, "kind") ?? "job",
            external_id: clip(raw.external_id, 200) ?? null,
            url: clip(raw.url, 500) ?? null,
            title: need(str(raw.title), "title").slice(0, 200),
            client_name: clip(raw.client_name, 120) ?? null,
            budget: clip(raw.budget, 120) ?? null,
            posted_at:
              isoDate(str(raw.posted_at), "posted_at")?.toISOString() ?? null,
            summary: clip(raw.summary, 8000) ?? null,
            original_text: listingText(raw.original_text),
            fit: oneOf(raw.fit, JOB_FITS, "fit") ?? null,
            draft: clip(raw.draft, 8000) ?? null,
          }
          const existing: { id: string; status: string } | null =
            row.external_id
              ? await rows<{ id: string; status: string } | null>(
                  db
                    .from("sales_jobs")
                    .select("id, status")
                    .eq("source", row.source)
                    .eq("external_id", row.external_id)
                    .maybeSingle(),
                )
              : null
          if (existing && existing.status !== "new") {
            out.push({
              title: row.title,
              id: existing.id,
              result: `kept (${existing.status})`,
            })
            continue
          }
          const saved = existing
            ? await rows<{ id: string } | null>(
                db
                  .from("sales_jobs")
                  .update(row)
                  .eq("id", existing.id)
                  .select("id")
                  .single(),
              )
            : await rows<{ id: string } | null>(
                db.from("sales_jobs").insert(row).select("id").single(),
              )
          out.push({
            title: row.title,
            id: saved?.id,
            result: existing ? "updated" : "added",
          })
        }
        return out
      },
    },
    {
      name: "sales_list_jobs",
      description:
        "Jobs in Sales → Jobs. Default: the approved ones, waiting for you to send (oldest approval first): send each draft exactly as written, then call sales_update_job with status sent (or failed with a note).",
      inputSchema: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["new", "approved", "sent", "skipped", "failed"],
            description: "Default approved",
          },
          source: { type: "string", enum: JOB_SOURCES },
          limit: { type: "number", description: "Default 20, max 100" },
        },
      },
      run: async (a, { db }) => {
        const status =
          oneOf(
            a.status,
            ["new", "approved", "sent", "skipped", "failed"],
            "status",
          ) ?? "approved"
        let q = db
          .from("sales_jobs")
          .select(JOB_COLUMNS)
          .eq("status", status)
          .order(status === "approved" ? "approved_at" : "created_at", {
            ascending: status === "approved",
          })
          .limit(num(a.limit, 20, 100))
        const source = oneOf(a.source, JOB_SOURCES, "source")
        if (source) q = q.eq("source", source)
        return rows(q)
      },
    },
    {
      name: "sales_update_job",
      description:
        "Report on a job: status sent once the reply went out (it becomes a deal in the pipeline), failed with status_note if it couldn't be sent, or skipped. Can also revise a still-new job's summary, original_text or draft.",
      write: true,
      inputSchema: {
        type: "object",
        properties: {
          id: { type: "string" },
          status: {
            type: "string",
            enum: ["new", "sent", "failed", "skipped"],
          },
          status_note: { type: "string" },
          summary: { type: "string" },
          original_text: { type: "string" },
          draft: { type: "string" },
        },
        required: ["id"],
      },
      run: async (a, { db }) => {
        const id = need(str(a.id), "id")
        const patch: Record<string, unknown> = {}
        const status = oneOf(
          a.status,
          ["new", "sent", "failed", "skipped"],
          "status",
        )
        if (status) patch.status = status
        if (a.status_note !== undefined)
          patch.status_note = clip(a.status_note, 1000) ?? null
        if (a.summary !== undefined)
          patch.summary = clip(a.summary, 8000) ?? null
        if (a.original_text !== undefined)
          patch.original_text = listingText(a.original_text)
        if (a.draft !== undefined) patch.draft = clip(a.draft, 8000) ?? null
        if (!Object.keys(patch).length) throw new ToolError("Nothing to change")
        const job = await rows(
          db
            .from("sales_jobs")
            .update(patch)
            .eq("id", id)
            .select(JOB_COLUMNS)
            .maybeSingle(),
        )
        if (!job) throw new ToolError("Job not found")
        return job
      },
    },
    {
      name: "sales_job_search_done",
      description:
        'End a job search the app asked for ("Cari job" in Sales → Jobs; its search_id comes with the request): after adding what you found with sales_add_jobs, report how many new jobs (found) and a short note in Indonesian (what you checked, anything that blocked you). The app stops showing "Mikel sedang mencari".',
      write: true,
      inputSchema: {
        type: "object",
        properties: {
          search_id: { type: "string" },
          found: { type: "number", description: "New jobs added" },
          note: { type: "string" },
        },
        required: ["search_id"],
      },
      run: async (a, { db }) => {
        const id = need(str(a.search_id), "search_id")
        const found =
          typeof a.found === "number" && Number.isFinite(a.found)
            ? Math.max(0, Math.round(a.found))
            : null
        const search = await rows(
          db
            .from("sales_job_searches")
            .update({
              finished_at: new Date().toISOString(),
              found,
              note: clip(a.note, 1000) ?? null,
            })
            .eq("id", id)
            .select("id, requested_at, finished_at, found")
            .maybeSingle(),
        )
        if (!search) throw new ToolError("Search not found")
        return search
      },
    },
    {
      name: "sales_list_deals",
      description:
        "The sales pipeline: deals with stage (prospect, contacted, replied, won, lost; set replied when the client answers), value, source and next follow-up date. Filter by stage.",
      inputSchema: {
        type: "object",
        properties: {
          stage: { type: "string", enum: DEAL_STAGES },
          limit: { type: "number", description: "Default 100, max 300" },
        },
      },
      run: async (a, { db }) => {
        let q = db
          .from("sales_deals")
          .select(
            "id, title, company, contact_name, source, stage, value, currency, url, notes, next_step_at, updated_at",
          )
          .order("updated_at", { ascending: false })
          .limit(num(a.limit, 100, 300))
        const stage = oneOf(a.stage, DEAL_STAGES, "stage")
        if (stage) q = q.eq("stage", stage)
        return rows(q)
      },
    },
    {
      name: "sales_save_deal",
      description:
        "Add a deal to the pipeline, or change one (pass id): move its stage, set the value, notes or next follow-up date.",
      write: true,
      inputSchema: {
        type: "object",
        properties: {
          id: { type: "string", description: "Leave out to add a deal" },
          title: { type: "string" },
          company: { type: "string" },
          contact_name: { type: "string" },
          source: { type: "string", enum: DEAL_SOURCES },
          stage: { type: "string", enum: DEAL_STAGES },
          value: { type: "number" },
          currency: { type: "string", description: "e.g. USD, IDR" },
          url: { type: "string" },
          notes: { type: "string" },
          next_step_at: { type: "string", description: "YYYY-MM-DD" },
        },
      },
      run: async (a, { db }) => {
        const patch: Record<string, unknown> = {}
        if (a.title !== undefined)
          patch.title = need(str(a.title), "title").slice(0, 160)
        for (const [key, max] of [
          ["company", 120],
          ["contact_name", 120],
          ["url", 500],
          ["notes", 4000],
        ] as const)
          if (a[key] !== undefined) patch[key] = clip(a[key], max) ?? null
        const source = oneOf(a.source, DEAL_SOURCES, "source")
        if (source) patch.source = source
        const stage = oneOf(a.stage, DEAL_STAGES, "stage")
        if (stage) patch.stage = stage
        if (a.value !== undefined) {
          const value = Number(a.value)
          if (!Number.isFinite(value) || value < 0)
            throw new ToolError('"value" is not an amount')
          patch.value = value
        }
        if (str(a.currency)) {
          const currency = str(a.currency).toUpperCase()
          if (!/^[A-Z]{3}$/.test(currency))
            throw new ToolError('"currency" is not a currency code')
          patch.currency = currency
        }
        if (a.next_step_at !== undefined)
          patch.next_step_at =
            isoDate(str(a.next_step_at), "next_step_at")
              ?.toISOString()
              .slice(0, 10) ?? null
        const id = opt(a.id)
        if (id) {
          const deal = await rows(
            db
              .from("sales_deals")
              .update(patch)
              .eq("id", id)
              .select("id, title, stage")
              .maybeSingle(),
          )
          if (!deal) throw new ToolError("Deal not found")
          return deal
        }
        if (!patch.title) throw new ToolError('"title" is required')
        return rows(
          db
            .from("sales_deals")
            .insert(patch)
            .select("id, title, stage")
            .single(),
        )
      },
    },
    {
      name: "sales_list_pitches",
      description:
        "Sales → Outreach: redesign pitches (a site we redesign for a prospect). Each has the company, their current website and contact email, who asked for it, your research, the email draft, the GitHub repo, where the redesign is hosted (preview_url), the link for the prospect (https://preview.kretyastudio.com/<slug>/, the same as preview_url once deployed) and stage (found, redesign, live, sent, replied, closed). Filter by stage or slug.",
      inputSchema: {
        type: "object",
        properties: {
          stage: { type: "string", enum: PITCH_STAGES },
          slug: { type: "string" },
        },
      },
      run: async (a, { db }) => {
        let q = db
          .from("sales_pitches")
          .select(
            "id, company, website_url, contact_email, slug, repo_url, preview_url, stage, requested_by, research, email_subject, email_body, notes, views, last_viewed_at, sent_at, updated_at",
          )
          .order("updated_at", { ascending: false })
          .limit(100)
        const stage = oneOf(a.stage, PITCH_STAGES, "stage")
        if (stage) q = q.eq("stage", stage)
        if (str(a.slug)) q = q.eq("slug", str(a.slug).toLowerCase())
        const list = await rows<Record<string, unknown>[] | null>(q)
        return (list ?? []).map((p) => ({
          ...p,
          link: `https://preview.kretyastudio.com/${p.slug}/`,
        }))
      },
    },
    {
      name: "sales_add_pitch",
      description:
        "Start a redesign pitch when a teammate says they want to redesign (or have redesigned) a site. Research the company first, then pass: company, website_url, research (Markdown: what they do, who they serve, what the current site gets wrong and what the redesign fixes), an email written for them (email_subject, email_body; put the link https://preview.kretyastudio.com/<slug>/ in the body; deploy the redesign to that folder), requested_by (the teammate's name) and repo_url if the redesign is already on GitHub. The slug is made from the company unless given. Returns the pitch and its link. A pitch for a website that already has one is refused: update that one instead.",
      write: true,
      inputSchema: {
        type: "object",
        properties: {
          company: { type: "string" },
          website_url: { type: "string" },
          contact_email: { type: "string" },
          research: { type: "string", description: "Markdown" },
          email_subject: { type: "string" },
          email_body: { type: "string" },
          requested_by: { type: "string" },
          repo_url: { type: "string" },
          notes: { type: "string" },
          slug: {
            type: "string",
            description: "Optional: a-z, 0-9 and dashes, 2 to 40 characters",
          },
        },
        required: ["company", "website_url"],
      },
      run: async (a, { db }) => {
        const company = need(str(a.company), "company").slice(0, 120)
        const website = need(str(a.website_url), "website_url").slice(0, 500)
        const host = (u: string) =>
          u
            .toLowerCase()
            .replace(/^https?:\/\//, "")
            .replace(/^www\./, "")
            .replace(/\/.*$/, "")
        const existing = await rows<
          { website_url: string | null; slug: string }[] | null
        >(db.from("sales_pitches").select("website_url, slug"))
        const twin = (existing ?? []).find(
          (p) => p.website_url && host(p.website_url) === host(website),
        )
        if (twin)
          throw new ToolError(
            `This website already has a pitch (slug "${twin.slug}"): use sales_update_pitch`,
          )
        const taken = new Set((existing ?? []).map((p) => p.slug))
        let slug = opt(a.slug)?.toLowerCase()
        if (slug) {
          if (!SLUG.test(slug))
            throw new ToolError(
              '"slug" must be a-z, 0-9 and dashes, 2 to 40 characters',
            )
          if (taken.has(slug)) throw new ToolError(`Slug "${slug}" is taken`)
        } else {
          const base = slugify(company) || slugify(host(website)) || "pitch"
          slug = base
          for (let n = 2; taken.has(slug); n++)
            slug = `${base.slice(0, 40 - String(n).length - 1)}-${n}`
        }
        const repo = clip(a.repo_url, 500)
        const pitch = await rows<Record<string, unknown>>(
          db
            .from("sales_pitches")
            .insert({
              company,
              website_url: website,
              slug,
              contact_email: clip(a.contact_email, 200) ?? null,
              research: clip(a.research, 12000) ?? null,
              email_subject: clip(a.email_subject, 300) ?? null,
              email_body: clip(a.email_body, 8000) ?? null,
              requested_by: clip(a.requested_by, 80) ?? null,
              notes: clip(a.notes, 4000) ?? null,
              repo_url: repo ?? null,
              // A repo means the redesign has started.
              stage: repo ? "redesign" : "found",
            })
            .select("id, company, slug, stage")
            .single(),
        )
        if (!pitch) throw new ToolError("Couldn't add the pitch")
        return {
          ...pitch,
          link: `https://preview.kretyastudio.com/${pitch.slug}/`,
        }
      },
    },
    {
      name: "sales_update_pitch",
      description:
        "Update a redesign pitch (by id or slug): set repo_url when a teammate sends the GitHub link (a found pitch moves to redesign); after pushing the redesign to the hosting, set preview_url (https, where it runs: https://preview.kretyastudio.com/<slug>/; the pitch then goes live). When a deploy fails, set deploy_error to why, in a short sentence a designer understands (the app shows it on the pitch). Can also revise the research, the email (email_subject, email_body), contact_email, requested_by, stage or notes. Never emails the prospect: a person sends the email from the app.",
      write: true,
      inputSchema: {
        type: "object",
        properties: {
          id: { type: "string" },
          slug: { type: "string" },
          repo_url: { type: "string" },
          preview_url: { type: "string", description: "https://…" },
          stage: { type: "string", enum: PITCH_STAGES },
          notes: { type: "string" },
          research: { type: "string", description: "Markdown" },
          email_subject: { type: "string" },
          email_body: { type: "string" },
          contact_email: { type: "string" },
          requested_by: { type: "string" },
          deploy_error: {
            type: "string",
            description: "Why the deploy failed (short, plain words)",
          },
        },
      },
      run: async (a, { db }) => {
        const patch: Record<string, unknown> = {}
        // Either answer ends a deploy the app asked for.
        if (a.deploy_error !== undefined) {
          patch.deploy_error = clip(a.deploy_error, 1000) ?? null
          patch.deploy_requested_at = null
        }
        if (a.repo_url !== undefined)
          patch.repo_url = clip(a.repo_url, 500) ?? null
        for (const [key, max] of [
          ["research", 12000],
          ["email_subject", 300],
          ["email_body", 8000],
          ["contact_email", 200],
          ["requested_by", 80],
        ] as const)
          if (a[key] !== undefined) patch[key] = clip(a[key], max) ?? null
        if (a.preview_url !== undefined) {
          const url = clip(a.preview_url, 500) ?? null
          if (url && !/^https:\/\//i.test(url))
            throw new ToolError('"preview_url" must start with https://')
          patch.preview_url = url
          if (url) {
            patch.deploy_requested_at = null
            patch.deploy_error = null
          }
        }
        const stage = oneOf(a.stage, PITCH_STAGES, "stage")
        if (stage) patch.stage = stage
        if (a.notes !== undefined) patch.notes = clip(a.notes, 4000) ?? null
        if (!Object.keys(patch).length) throw new ToolError("Nothing to change")
        const id = opt(a.id)
        const slug = opt(a.slug)?.toLowerCase()
        if (!id && !slug) throw new ToolError('"id" or "slug" is required')
        if (patch.repo_url && !stage) {
          // A repo means the redesign has started (as in the app).
          let current = db.from("sales_pitches").select("stage")
          current = id ? current.eq("id", id) : current.eq("slug", slug!)
          const row = await rows<{ stage: string } | null>(
            current.maybeSingle(),
          )
          if (row?.stage === "found") patch.stage = "redesign"
        }
        let q = db.from("sales_pitches").update(patch)
        q = id ? q.eq("id", id) : q.eq("slug", slug!)
        const pitch = await rows<Record<string, unknown> | null>(
          q.select("id, company, slug, preview_url, stage").maybeSingle(),
        )
        if (!pitch) throw new ToolError("Pitch not found")
        return {
          ...pitch,
          link: `https://preview.kretyastudio.com/${pitch.slug}/`,
        }
      },
    },
  ]
}

// After the constants above (they'd be in their temporal dead zone inside
// TOOLS' initializer).
TOOLS.push(...SALES_TOOLS())
