'use client'

import { useEffect, useRef, useState } from 'react'

type Props = {
  value: number
  children: React.ReactNode
  className?: string
}

/**
 * Wraps a value display and flashes a green (up) or red (down) glow
 * whenever the value changes — the "live ticker" feel.
 */
export default function FlashValue({ value, children, className = '' }: Props) {
  const prev = useRef(value)
  const [flash, setFlash] = useState<'up' | 'down' | null>(null)

  useEffect(() => {
    if (value === prev.current) return
    setFlash(value > prev.current ? 'up' : 'down')
    prev.current = value
    const t = setTimeout(() => setFlash(null), 650)
    return () => clearTimeout(t)
  }, [value])

  return (
    <span
      className={`transition-colors duration-500 rounded ${className} ${
        flash === 'up' ? 'bg-gain/20' : flash === 'down' ? 'bg-loss/20' : ''
      }`}
    >
      {children}
    </span>
  )
}
