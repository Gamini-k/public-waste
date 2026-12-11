import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion'
import type { ReactNode } from 'react'

interface CardProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children: ReactNode
  interactive?: boolean
}

export function Card({
  children,
  className = '',
  interactive = false,
  ...props
}: CardProps) {
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      className={`rounded-card border-line bg-panel border p-5 shadow-[0_18px_48px_rgb(0_0_0/12%)] sm:p-6 ${className}`}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      whileHover={
        interactive && !reduceMotion ? { y: -4, borderColor: '#435746' } : undefined
      }
      {...props}
    >
      {children}
    </motion.div>
  )
}
