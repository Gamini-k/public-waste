export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const variants: Record<ButtonVariant, string> = {
  primary:
    'border border-neon/70 bg-neon text-void shadow-[0_0_24px_rgb(196_255_77/13%)] hover:bg-[#d6ff82] hover:shadow-[0_0_30px_rgb(196_255_77/22%)]',
  secondary:
    'border border-line-bright bg-panel-raised text-white hover:border-neon/40 hover:bg-panel-soft',
  ghost: 'border border-transparent text-mist hover:bg-white/5 hover:text-white',
  danger: 'border border-danger/30 bg-danger/10 text-danger hover:bg-danger/15',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-9 gap-2 rounded-lg px-3 text-xs',
  md: 'min-h-11 gap-2.5 rounded-xl px-4 text-sm',
  lg: 'min-h-13 gap-3 rounded-xl px-5 text-sm',
}

export function buttonClassNames(
  variant: ButtonVariant,
  size: ButtonSize,
  className = '',
) {
  return `inline-flex items-center justify-center font-semibold transition duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 disabled:pointer-events-none disabled:opacity-45 motion-reduce:transform-none ${variants[variant]} ${sizes[size]} ${className}`
}
