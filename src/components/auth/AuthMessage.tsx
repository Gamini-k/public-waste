interface AuthMessageProps {
  children: string
  tone?: 'error' | 'success' | 'info'
}

const toneClasses = {
  error: 'border-danger/30 bg-danger/[0.08] text-danger',
  success: 'border-neon/20 bg-neon/[0.06] text-neon',
  info: 'border-line-bright bg-abyss text-mist',
}

export function AuthMessage({ children, tone = 'error' }: AuthMessageProps) {
  return (
    <p
      aria-live="polite"
      className={`rounded-xl border px-3.5 py-3 text-sm leading-6 ${toneClasses[tone]}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      {children}
    </p>
  )
}
