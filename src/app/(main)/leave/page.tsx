import { LeaveView } from "./leave-view"

export const dynamic = "force-dynamic"

export default function LeaveRoute({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  return <LeaveView searchParams={searchParams} />
}
