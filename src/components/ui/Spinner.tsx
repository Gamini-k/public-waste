import { LoaderCircle } from 'lucide-react'

interface SpinnerProps {
  label?: string
  size?: number
}

export function Spinner({ label = 'Loading', size = 20 }: SpinnerProps) {
  return (
    <span
      aria-label={label}
      className="text-mist inline-flex items-center gap-2 text-sm"
      role="status"
    >
      <LoaderCircle
        aria-hidden="true"
        className="text-neon animate-spin motion-reduce:animate-none"
        size={size}
      />
      <span className="sr-only">{label}</span>
    </span>
  )
}

export function LoadingState({ label = 'Loading content' }: { label?: string }) {
  return (
    <div className="rounded-card border-line bg-panel flex min-h-44 items-center justify-center border">
      <Spinner label={label} />
    </div>
  )
}
