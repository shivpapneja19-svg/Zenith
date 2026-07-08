'use client'

import { useState } from 'react'

type Props = {
  ticker: string
  size?: number
  className?: string
}

// Deterministic accent color per ticker for the last-resort monogram
const PALETTE = ['#2dd4bf', '#4a9eff', '#a78bfa', '#f59e0b', '#34d399', '#f87171', '#818cf8']
function accentFor(ticker: string) {
  let h = 0
  for (const c of ticker) h = (h * 31 + c.charCodeAt(0)) % 997
  return PALETTE[h % PALETTE.length]
}

/**
 * Real company logo for any listed stock or ETF, resolved through a
 * fallback chain of two independent logo CDNs. Between them, virtually
 * every US-listed security has coverage. The monogram only appears for
 * non-company symbols (indices like ^VIX, FX pairs) or if both CDNs
 * are unreachable.
 */
export default function StockLogo({ ticker, size = 22, className = '' }: Props) {
  // Indices / FX / futures aren't companies — no logo exists anywhere
  const symbolic = ticker.startsWith('^') || ticker.includes('=') || ticker.includes('-Y.')

  // Crypto pairs (BTC-USD) resolve through the crypto logo path
  const cryptoMatch = ticker.match(/^([A-Z]+)-USD$/)
  const sources = cryptoMatch
    ? [
        `https://assets.parqet.com/logos/crypto/${cryptoMatch[1]}?format=png&size=${size * 2}`,
        `https://financialmodelingprep.com/image-stock/${encodeURIComponent(ticker)}.png`,
      ]
    : [
        `https://assets.parqet.com/logos/symbol/${encodeURIComponent(ticker)}?format=png&size=${size * 2}`,
        `https://financialmodelingprep.com/image-stock/${encodeURIComponent(ticker)}.png`,
      ]
  const [srcIdx, setSrcIdx] = useState(0)

  if (symbolic || srcIdx >= sources.length) {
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
      src={sources[srcIdx]}
      alt={`${ticker} logo`}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setSrcIdx((i) => i + 1)}
      className={`rounded-full bg-white/95 object-contain flex-shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  )
}
