"use client"

import { roundScore } from "@/entities/performance/lib/kpi-monthly"
import { useDateLocale, useLocale } from "@/shared/i18n/client"
import { format, parseISO } from "date-fns"
import * as React from "react"

/** Scores, days and months of the monthly KPI in the page's language. */
export function useKpiFormat() {
  const locale = useLocale()
  const dateLocale = useDateLocale()
  return React.useMemo(() => {
    const number = (min: number, max: number) =>
      new Intl.NumberFormat(locale === "en" ? "en-US" : "id-ID", {
        minimumFractionDigits: min,
        maximumFractionDigits: max,
      })
    const final = number(1, 1)
    const work = number(0, 2)
    const days = number(0, 1)
    const rubric = number(1, 2)
    const day = (date: string, pattern: string) =>
      format(parseISO(date), pattern, { locale: dateLocale })
    return {
      /** 0–100 with one decimal: "78,7". */
      final: (n: number) => final.format(roundScore(n)),
      /** 1–5, up to two decimals: "3,92". */
      work: (n: number) => work.format(n),
      /** A rubric average, up to two decimals: "4,0", "3,85". */
      rubric: (n: number) => rubric.format(n),
      days: (n: number) => days.format(n),
      /** "Januari 2027" */
      month: (m: string) => day(`${m}-01`, "MMMM yyyy"),
      /** "Jan" */
      monthShort: (m: string) => day(`${m}-01`, "MMM"),
      date: (iso: string) => day(iso, "d MMM yyyy"),
      /** "12 Jan" */
      dateShort: (date: string) => day(date, "d MMM"),
      /** "4–10 Jan" */
      week: (start: string, end: string) =>
        start === end
          ? day(start, "d MMM")
          : `${day(start, "d")}–${day(end, "d MMM")}`,
    }
  }, [locale, dateLocale])
}
