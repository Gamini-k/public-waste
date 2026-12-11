import type { ReactNode } from 'react'

export type StatusTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info'

interface StatusBadgeProps {
  children: ReactNode
  tone?: StatusTone
  dot?: boolean
  className?: string
}

const tones: Record<StatusTone, string> = {
  success: 'border-neon/20 bg-neon/8 text-neon',
  warning: 'border-warning/20 bg-warning/8 text-warning',
  danger: 'border-danger/20 bg-danger/8 text-danger',
  neutral: 'border-line-bright bg-panel-raised text-mist',
  info: 'border-sky-300/20 bg-sky-300/8 text-sky-200',
}

export function StatusBadge({
  children,
  tone = 'neutral',
  dot = false,
  className = '',
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex min-h-7 items-center gap-2 rounded-full border px-2.5 py-1 text-[0.68rem] font-semibold tracking-wide ${tones[tone]} ${className}`}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`size-1.5 rounded-full ${
            tone === 'success'
              ? 'bg-neon'
              : tone === 'warning'
                ? 'bg-warning'
                : tone === 'danger'
                  ? 'bg-danger'
                  : tone === 'info'
                    ? 'bg-sky-200'
                    : 'bg-muted'
          }`}
        />
      )}
      {children}
    </span>
  )
}
