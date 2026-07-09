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
// Purpose-built glyphs for market indices that have no company logo.
const INDEX_ICON: Record<string, { bg: string; fg: string; glyph: React.ReactNode }> = {
  '^VIX': {
    bg: '#f8717118', fg: '#f87171',
    // volatility gauge: a semicircle dial with a needle
    glyph: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M4 16a8 8 0 0 1 16 0" />
        <path d="M12 16l4-4" />
        <circle cx="12" cy="16" r="1.3" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  'DX-Y.NYB': {
    bg: '#34d39918', fg: '#34d399',
    // dollar index
    glyph: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3v18" />
        <path d="M16 7.5a4 4 0 0 0-4-2.5C9.8 5 8 6.3 8 8s1.8 2.5 4 3 4 1.3 4 3-1.8 3-4 3a4 4 0 0 1-4-2.5" />
      </svg>
    ),
  },
}

export default function StockLogo({ ticker, size = 22, className = '' }: Props) {
  // Indices / FX / futures aren't companies — no logo exists anywhere
  const symbolic = ticker.startsWith('^') || ticker.includes('=') || ticker.includes('-Y.')

  // Purpose-built index icons (VIX volatility gauge, Dollar Index)
  const idx = INDEX_ICON[ticker]
  if (idx) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full flex-shrink-0 ${className}`}
        style={{ width: size, height: size, background: idx.bg, color: idx.fg, border: `1px solid ${idx.fg}33` }}
      >
        <span style={{ width: size * 0.58, height: size * 0.58 }} className="inline-flex">{idx.glyph}</span>
      </span>
    )
  }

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
      onLoad={(e) => {
        // Some CDNs return a 200 with an empty/1px placeholder for tickers
        // they don't have — treat that as a miss and fall to the next source.
        const img = e.currentTarget
        if (img.naturalWidth <= 2 || img.naturalHeight <= 2) setSrcIdx((i) => i + 1)
      }}
      className={`rounded-full bg-white/95 object-contain flex-shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  )
}
