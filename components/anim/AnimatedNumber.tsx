'use client'

import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'

type Props = {
  value: number
  duration?: number
  format?: (n: number) => string
  className?: string
}

/**
 * Counts up (or down) to a target value with an ease-out curve.
 * Re-animates whenever `value` changes, starting from the previous value.
 */
export default function AnimatedNumber({ value, duration = 0.9, format, className }: Props) {
  const reduced = useReducedMotion()
  const [display, setDisplay] = useState(value)
  const fromRef = useRef(value)
  const raf = useRef<number>(0)

  useEffect(() => {
    if (reduced) { setDisplay(value); return }
    const from = fromRef.current
    const to = value
    if (from === to) return
    const start = performance.now()

    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / (duration * 1000))
      const eased = 1 - Math.pow(1 - p, 4)
      setDisplay(from + (to - from) * eased)
      if (p < 1) raf.current = requestAnimationFrame(tick)
      else fromRef.current = to
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [value, duration, reduced])

  const text = format ? format(display) : Math.round(display).toLocaleString()
  return <span className={className}>{text}</span>
}
