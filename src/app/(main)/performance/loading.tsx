import { Skeleton } from "@/components/ui/skeleton"

export default function PerformanceLoading() {
  return (
    <div className="flex flex-col">
      <div className="flex items-end justify-between min-h-9 pb-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-8 w-72" />
      </div>
      <div className="-mx-3 flex gap-1">
        {[72, 96, 88].map((w) => (
          <Skeleton key={w} className="h-8 rounded-full" style={{ width: w }} />
        ))}
      </div>
      <div className="stat-strip my-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="stat-tile gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-6 w-16" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-4 h-64 w-full" />
    </div>
  )
}
