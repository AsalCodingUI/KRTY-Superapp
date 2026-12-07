import { LeavePage } from "@/page-slices/leave"
import { createAdminClient } from "@/shared/api/supabase/admin"
import { createClient } from "@/shared/api/supabase/server"
import { getT } from "@/shared/i18n/server"
import { Database } from "@/shared/types/database.types"

import {
  getAttendanceLogLocalDate,
  getLocalDateString,
} from "@/shared/lib/date"
import { resolveEffectiveUserId } from "@/shared/lib/impersonation-server"
import { resolveProfileByUserIdOrEmail } from "@/shared/lib/profile-resolution"
import { annualLeaveSummary } from "@/shared/lib/leave"
import { canManageByRole } from "@/shared/lib/roles"

type AttendanceLogWithProfile =
  Database["public"]["Tables"]["attendance_logs"]["Row"] & {
    profiles: {
      full_name: string | null
      avatar_url: string | null
      job_title: string | null
    } | null
  }

type Profile = Database["public"]["Tables"]["profiles"]["Row"]

/** The leave page, for /leave and /leave/[tab]. */
export async function LeaveView({
  searchParams,
  tab,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
  /** The tab from /leave/[tab] (none: Persetujuan). */
  tab?: string
}) {
  const supabase = await createClient()
  const [resolvedSearchParams, t, { data: auth }] = await Promise.all([
    searchParams,
    getT("leave"),
    supabase.auth.getUser(),
  ])
  const user = auth.user
  if (!user) return <div>{t("pleaseLogin")}</div>

  const effectiveUserId = await resolveEffectiveUserId(
    supabase,
    user.id,
    user.email,
  )

  const ADMIN_REQUEST_COLUMNS =
    "id,start_date,end_date,leave_type,reason,review_note,proof_url,status,created_at,updated_at,user_id,profiles(full_name, avatar_url)"
  const page = Number(resolvedSearchParams.page) || 1
  const pageSize = 20
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1
  const attendancePageSize = 250
  const attendanceFrom = 0
  const attendanceTo = attendanceFrom + attendancePageSize - 1
  const attendanceWindowDays = 90
  const attendanceStart = new Date()
  attendanceStart.setDate(attendanceStart.getDate() - attendanceWindowDays)
  const attendanceStartDate = getLocalDateString(attendanceStart)
  const now = new Date()
  const today = getLocalDateString(now)
  const yearStart = getLocalDateString(new Date(now.getFullYear(), 0, 1))
  const yearEnd = getLocalDateString(new Date(now.getFullYear(), 11, 31))

  // Profile first (needed for the role check). Alongside it, the profiles
  // sharing the sign-in email, which the employee view needs: the profile's
  // email is almost always that one, so this saves a round trip after it.
  const sameEmailIds = async (email: string) => {
    const { data } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", email)
    return ((data || []) as { id: string }[]).map((row) => row.id)
  }
  const [profile, signInEmailIds] = await Promise.all([
    resolveProfileByUserIdOrEmail<Profile>(
      supabase,
      "id, krt_id, email, full_name, avatar_url, role, job_title, team_id, created_at, updated_at, manager_id, is_super_admin, join_date, employment_type",
      effectiveUserId,
      effectiveUserId === user.id ? user.email : null,
    ),
    user.email ? sameEmailIds(user.email) : null,
  ])

  if (!profile) {
    return <div>{t("profileNotFound")}</div>
  }

  // --- JALUR 1: STAKEHOLDER (Admin View) ---
  if (canManageByRole(profile?.role)) {
    const withAttendance = tab === "attendance"
    // A session clocked in late yesterday (UTC date) can fall on today here.
    const yesterday = getLocalDateString(
      new Date(now.getTime() - 24 * 60 * 60 * 1000),
    )
    // 🚀 PARALLEL FETCH: Count + Requests + Profiles
    const [
      countResult,
      requestsResult,
      profilesResult,
      attendanceLogsResult,
      approvedAnnualResult,
      pendingCountResult,
      approvedCountResult,
      onLeaveTodayCountResult,
    ] = await Promise.all([
      // Every pending request (they need action), then paged history.
      supabase
        .from("leave_requests")
        .select("id", { count: "exact", head: true })
        .neq("status", "pending"),
      Promise.all([
        supabase
          .from("leave_requests")
          .select(ADMIN_REQUEST_COLUMNS)
          .eq("status", "pending")
          .order("start_date", { ascending: true }),
        supabase
          .from("leave_requests")
          .select(ADMIN_REQUEST_COLUMNS)
          .neq("status", "pending")
          .order("created_at", { ascending: false })
          .range(from, to),
      ]).then(([pending, history]) => ({
        data: [...(pending.data || []), ...(history.data || [])],
      })),
      supabase
        .from("profiles")
        .select(
          "id, full_name, avatar_url, job_title, join_date, employment_type",
        )
        .order("full_name", { ascending: true }),
      // The 90 days of attendance only for its own tab (72 KB the other
      // tabs never show; switching to it refreshes the page for them).
      // Otherwise today's sessions alone, for the stats band.
      withAttendance
        ? supabase
            .from("attendance_logs")
            .select(
              // The person comes from the profiles list on the page.
              "id,user_id,date,clock_in,clock_out,is_break,break_total,break_start,status,notes",
            )
            .gte("date", attendanceStartDate)
            .order("date", { ascending: false })
            .order("clock_in", { ascending: false })
            .range(attendanceFrom, attendanceTo)
        : supabase
            .from("attendance_logs")
            .select("id,date,clock_in,clock_out")
            .gte("date", yesterday),
      supabase
        .from("leave_requests")
        .select("user_id,start_date,end_date")
        .eq("status", "approved")
        .eq("leave_type", "Annual Leave")
        .lte("start_date", yearEnd)
        .gte("end_date", yearStart),
      supabase
        .from("leave_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      supabase
        .from("leave_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "approved"),
      supabase
        .from("leave_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "approved")
        .lte("start_date", today)
        .gte("end_date", today),
    ])

    // One balance rule for everyone (see shared/lib/leave).
    const approvedByUser = new Map<
      string,
      { start_date: string; end_date: string }[]
    >()
    for (const req of approvedAnnualResult.data || []) {
      const list = approvedByUser.get(req.user_id) ?? []
      list.push(req)
      approvedByUser.set(req.user_id, list)
    }

    const hydratedProfiles = (profilesResult.data || []).map(
      (p: {
        id: string
        full_name: string | null
        avatar_url: string | null
        job_title: string | null
        join_date: string | null
        employment_type: string
      }) => {
        const summary = annualLeaveSummary(
          approvedByUser.get(p.id) ?? [],
          new Date().getFullYear(),
          p,
        )
        return {
          ...p,
          leave_quota: summary.quota,
          leave_note: summary.noteKey
            ? t(summary.noteKey, summary.noteVars)
            : null,
          leave_used: summary.used,
          leave_balance: summary.remaining,
        }
      },
    )

    const todayAttendanceLogs = (
      (attendanceLogsResult.data || []) as AttendanceLogWithProfile[]
    ).filter((log) => getAttendanceLogLocalDate(log) === today)
    const presentToday = todayAttendanceLogs.length
    const currentlyActive = todayAttendanceLogs.filter(
      (log) => !log.clock_out,
    ).length

    return (
      <LeavePage
        role="stakeholder"
        profile={profile}
        requests={requestsResult.data || []}
        profiles={hydratedProfiles}
        attendanceLogs={
          withAttendance
            ? ((attendanceLogsResult.data || []) as AttendanceLogWithProfile[])
            : undefined
        }
        page={page}
        pageSize={pageSize}
        totalCount={countResult.count || 0}
        overviewStats={{
          onLeaveToday: onLeaveTodayCountResult.count || 0,
          pendingRequests: pendingCountResult.count || 0,
          totalApproved: approvedCountResult.count || 0,
          presentToday,
          currentlyActive,
        }}
      />
    )
  }

  // --- JALUR 2: EMPLOYEE (Karyawan View) ---
  // Only the employee view needs the duplicate-profile ids.
  const scopedProfileIds = Array.from(
    new Set([
      profile.id,
      ...(profile.email
        ? profile.email === user.email && signInEmailIds
          ? signInEmailIds
          : await sameEmailIds(profile.email)
        : []),
    ]),
  )

  const adminSupabase = createAdminClient()

  // A member has few requests: load them all once, newest first. The page
  // derives balances from them and the details modal pages them client-side.
  const [requestsResult, attendanceLogsResult] = await Promise.all([
    adminSupabase
      .from("leave_requests")
      .select(
        "id,start_date,end_date,leave_type,reason,review_note,proof_url,status,created_at,updated_at,user_id",
      )
      .in("user_id", scopedProfileIds)
      .order("created_at", { ascending: false }),
    adminSupabase
      .from("attendance_logs")
      .select(
        "id,user_id,date,clock_in,clock_out,is_break,break_total,break_start,status,notes,created_at",
      )
      .in("user_id", scopedProfileIds)
      .gte("date", attendanceStartDate)
      .order("date", { ascending: false })
      .order("clock_in", { ascending: false })
      .range(attendanceFrom, attendanceTo),
  ])
  const memberRequests = requestsResult.data || []

  return (
    <LeavePage
      role="employee"
      profile={profile}
      requests={memberRequests}
      statsRequests={memberRequests}
      attendanceLogs={attendanceLogsResult.data || []}
      page={page}
      pageSize={memberRequests.length}
      totalCount={memberRequests.length}
    />
  )
}
