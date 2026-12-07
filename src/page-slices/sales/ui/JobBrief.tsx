"use client"

import { AiSparkle } from "@/components/ai-sparkle"
import { Markdown } from "@/components/markdown"
import { SegmentedControl } from "@/components/segmented-control"
import { SwitchEnter } from "@/components/switch-enter"
import { cn } from "@/lib/utils"
import { useT } from "@/shared/i18n/client"
import { useMemo, useState } from "react"

/**
 * A job's notes, laid out as the 360 review's result: Mikel's summary in
 * one card, a section per "## " heading (keep / start / stop there), and
 * the listing word for word beside it, one segmented switch away.
 */

/** A section's accent dot, by what its heading says (Mikel writes them in
 *  Indonesian; the English ones read the same). */
function dotFor(title: string) {
  const t = title.toLowerCase()
  if (/tidak|risiko|risk|why not|no draft/.test(t)) return "bg-warning"
  if (/cocok|dipilih|fit/.test(t)) return "bg-success"
  if (/perlu|tim|needs|team/.test(t)) return "bg-info"
  return null
}

/** "## Heading" blocks → sections; text before the first (or without any)
 *  is one section under `fallback`. */
function sectionsOf(markdown: string, fallback: string) {
  const out: { title: string; body: string }[] = []
  let title = fallback
  let body: string[] = []
  const flush = () => {
    const text = body.join("\n").trim()
    if (text) out.push({ title, body: text })
  }
  for (const line of markdown.split("\n")) {
    const heading = /^#{1,3}\s+(.+?)\s*#*\s*$/.exec(line)
    if (heading) {
      flush()
      title = heading[1]
      body = []
    } else body.push(line)
  }
  flush()
  return out
}

const CARD = "border-border rounded-card flex flex-col border"
const SECTION =
  "border-border flex flex-col gap-3 border-t p-6 first:border-t-0"
const LABEL = "text-muted-foreground flex items-center gap-2 text-sm"

export function JobBrief({
  summary,
  original,
}: {
  summary: string | null
  original: string | null
}) {
  const t = useT("sales")
  const [view, setView] = useState<"summary" | "original">("summary")
  const sections = useMemo(
    () => (summary ? sectionsOf(summary, t("summary")) : []),
    [summary, t],
  )

  const written =
    sections.length > 0 ? (
      <section className={CARD}>
        {sections.map(({ title, body }, i) => {
          const dot = dotFor(title)
          return (
            <div key={i} className={SECTION}>
              <p className={LABEL}>
                {dot && (
                  <span
                    aria-hidden
                    className={cn("size-2 rounded-full", dot)}
                  />
                )}
                {title}
              </p>
              <Markdown className="text-foreground leading-[1.75]">
                {body}
              </Markdown>
            </div>
          )
        })}
      </section>
    ) : (
      <p className="text-muted-foreground text-sm">{t("noSummary")}</p>
    )

  if (!original?.trim()) return written

  return (
    <div className="flex flex-col gap-2">
      <SegmentedControl
        fitContent
        value={view}
        onChange={setView}
        items={[
          { value: "summary", label: t("summary"), leadingIcon: AiSparkle },
          { value: "original", label: t("jobOriginal") },
        ]}
      />
      <SwitchEnter value={view}>
        {view === "summary" ? (
          written
        ) : (
          <section className={CARD}>
            <div className={SECTION}>
              <p className={LABEL}>{t("jobOriginalNote")}</p>
              <p className="text-foreground text-title leading-[1.75] whitespace-pre-line">
                {original}
              </p>
            </div>
          </section>
        )}
      </SwitchEnter>
    </div>
  )
}
