import { createAdminClient } from "@/shared/api/supabase/admin"
import { publicOrigin, SITE_NAME } from "@/shared/og/site"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { after } from "next/server"
import { cache } from "react"

export const dynamic = "force-dynamic"

/**
 * A redesign pitch's public link (client.kretyastudio.com/<slug>, rewritten
 * here by middleware; /o/<slug> on the app): the redesign, running on the
 * studio's hosting, filling the window under our address. Only a pitch
 * with a hosting address shows; each open is counted (Sales → Outreach).
 */
const pitchFor = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return null
  const { data } = await createAdminClient()
    .from("sales_pitches")
    .select("company, preview_url")
    .eq("slug", slug)
    .not("preview_url", "is", null)
    .maybeSingle()
  return data as { company: string; preview_url: string } | null
})

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const [pitch, origin] = await Promise.all([pitchFor(slug), publicOrigin()])
  const title = pitch ? `${pitch.company} · ${SITE_NAME}` : SITE_NAME
  const description = pitch
    ? `A redesign of the ${pitch.company} website by ${SITE_NAME}.`
    : `A link shared by ${SITE_NAME}.`
  return {
    metadataBase: new URL(origin),
    title,
    description,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    openGraph: { siteName: SITE_NAME, type: "website", title, description },
  }
}

export default async function PitchPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const pitch = await pitchFor(slug)
  if (!pitch) notFound()
  // After the response: the count never slows the page.
  after(async () => {
    await createAdminClient().rpc("sales_pitch_viewed", { p_slug: slug })
  })
  return (
    <iframe
      src={pitch.preview_url}
      title={pitch.company}
      className="fixed inset-0 size-full border-0 bg-white"
      allow="fullscreen; clipboard-write"
    />
  )
}
