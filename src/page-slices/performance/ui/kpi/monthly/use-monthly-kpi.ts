"use client"

import { usesMonthlyKpi } from "@/entities/performance/lib/kpi-monthly"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { performanceRead } from "../../read"

/** One person's months in a period; shared by their page and the home card. */
export function useMonthlyKpi(userId: string, scope: string) {
  return useQuery({
    queryKey: ["kpi-monthly", userId, scope],
    queryFn: () => performanceRead.monthlyKpi(userId, scope),
    enabled: usesMonthlyKpi(scope),
    staleTime: 30_000,
  })
}

/** Refreshes everything computed from days, scores and reviews. */
export function useRefreshMonthlyKpi() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all(
      [
        "kpi-monthly",
        "kpi-monthly-team",
        "kpi-days",
        "kpi-work",
        "kpi-internal",
      ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    )
}
