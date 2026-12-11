interface SkeletonProps {
  className?: string
  label?: string
}

export function Skeleton({ className = '', label = 'Loading' }: SkeletonProps) {
  return (
    <div
      aria-label={label}
      className={`animate-pulse rounded-lg bg-white/[0.06] motion-reduce:animate-none ${className}`}
      role="status"
    />
  )
}

export function SkeletonCard() {
  return (
    <div
      aria-label="Loading card"
      className="rounded-card border-line bg-panel border p-5"
      role="status"
    >
      <Skeleton className="size-10 rounded-xl" />
      <Skeleton className="mt-5 h-4 w-2/3" />
      <Skeleton className="mt-3 h-3 w-full" />
      <Skeleton className="mt-2 h-3 w-4/5" />
    </div>
  )
}
