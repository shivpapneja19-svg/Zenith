'use client'

import { useState } from 'react'

type Props = {
  ticker: string
  size?: number
  className?: string
}

// Deterministic accent color per ticker for the fallback monogram
const PALETTE = ['#2dd4bf', '#4a9eff', '#a78bfa', '#f59e0b', '#34d399', '#f87171', '#818cf8']
function accentFor(ticker: string) {
  let h = 0
  for (const c of ticker) h = (h * 31 + c.charCodeAt(0)) % 997
  return PALETTE[h % PALETTE.length]
}

/**
 * Real company logo for a stock ticker (Parqet logo CDN), falling back to
 * a colored monogram for indices, futures, or anything without a logo.
 */
export default function StockLogo({ ticker, size = 22, className = '' }: Props) {
  // Indices / FX / futures have no company logo — go straight to monogram
  const symbolic = ticker.startsWith('^') || ticker.includes('=') || ticker.includes('-Y.')
  const [failed, setFailed] = useState(false)

  if (symbolic || failed) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full font-bold flex-shrink-0 ${className}`}
        style={{
          width: size,
          height: size,
          fontSize: size * 0.42,
          background: `${accentFor(ticker)}22`,
          color: accentFor(ticker),
          border: `1px solid ${accentFor(ticker)}44`,
        }}
      >
        {ticker.replace('^', '')[0]}
      </span>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://assets.parqet.com/logos/symbol/${encodeURIComponent(ticker)}?format=png&size=${size * 2}`}
      alt={`${ticker} logo`}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`rounded-full bg-white/95 object-contain flex-shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  )
}
