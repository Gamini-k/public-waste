import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion'
import { useEffect } from 'react'

interface AnimatedCounterProps {
  value: number
  suffix?: string
  label: string
}

export function AnimatedCounter({ value, suffix = '', label }: AnimatedCounterProps) {
  const reduceMotion = useReducedMotion()
  const count = useMotionValue(reduceMotion ? value : 0)
  const rounded = useTransform(count, (current) => Math.round(current))

  useEffect(() => {
    if (reduceMotion) {
      count.set(value)
      return
    }

    const animation = animate(count, value, { duration: 1, ease: 'easeOut' })
    return () => animation.stop()
  }, [count, reduceMotion, value])

  return (
    <span aria-label={`${value}${suffix} ${label}`} className="tabular-nums">
      <motion.span aria-hidden="true">{rounded}</motion.span>
      {suffix}
    </span>
  )
}
