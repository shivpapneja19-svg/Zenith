'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { fetchTrend, type PortfolioTrend } from '@/app/lib/api'
import AnimatedNumber from './anim/AnimatedNumber'

const PERIODS = [
  { key: '1d', label: '1D', api: '1d', word: 'day' },
  { key: '1w', label: '1W', api: '5d', word: 'week' },
  { key: '1m', label: '1M', api: '1mo', word: 'month' },
  { key: '3m', label: '3M', api: '3mo', word: 'quarter' },
  { key: '1y', label: '1Y', api: '1y', word: 'year' },
] as const

const EASE = [0.22, 1, 0.36, 1] as const

export default function NetWorthHero() {
  const reduced = useReducedMotion()
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(PERIODS[2]) // default 1M
  const [trend, setTrend] = useState<PortfolioTrend | null>(null)
  const [loading, setLoading] = useState(true)
  const cache = useRef<Record<string, PortfolioTrend>>({})

  useEffect(() => {
    const cached = cache.current[period.api]
    if (cached) {
      // Instant swap — no refetch, animation replays immediately
      setTrend(cached)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    fetchTrend(period.api)
      .then((data) => {
        if (cancelled) return
        cache.current[period.api] = data
        setTrend(data)
      })
      .catch(() => { if (!cancelled) setTrend(null) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [period])

  const up = (trend?.change ?? 0) >= 0
  const stroke = up ? 'var(--color-gain)' : 'var(--color-loss)'

  const pts = trend?.points ?? []
  const W = 900, H = 150
  let linePath = '', areaPath = ''
  if (pts.length > 1) {
    const vals = pts.map((p) => p.v)
    const min = Math.min(...vals), max = Math.max(...vals)
    const range = max - min || 1
    const coords = pts.map((p, i) => {
      const x = (i / (pts.length - 1)) * W
      const y = H - ((p.v - min) / range) * (H - 12) - 6
      return [x, y]
    })
    linePath = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
    areaPath = `${linePath} L${W},${H} L0,${H} Z`
  }

  const endValue = trend?.end_value ?? 0
  const dollars = Math.abs(trend?.change ?? 0)
  const pct = Math.abs(trend?.change_pct ?? 0)

  // Reveal replays only when the DATA changes (not on the period click,
  // which fires before the fetch resolves). Keeps the old chart static
  // until the new one is ready, then wipes it in left-to-right.
  const revealKey = `${period.api}-${pts.length}-${Math.round(endValue)}`

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
      <div className="text-label text-[12px] mb-1.5">Net worth</div>
      <div className="flex items-baseline gap-1 font-mono text-[clamp(2.5rem,6vw,3.4rem)] font-bold tracking-[-0.02em] text-bright leading-none">
        {loading && !trend ? (
          <span className="text-muted">—</span>
        ) : (
          <>$<AnimatedNumber value={endValue} format={(n) => Math.round(n).toLocaleString()} /></>
        )}
      </div>

      <div className="flex items-center flex-wrap gap-x-5 gap-y-1 mt-3">
        <span className={`text-[13px] font-medium ${up ? 'text-gain' : 'text-loss'}`}>
          {up ? '▲' : '▼'} ${dollars.toLocaleString(undefined, { maximumFractionDigits: 0 })} ({pct.toFixed(2)}%)
        </span>
        <span className="text-muted text-[12px]">this {period.word}</span>

        <div className="ml-auto flex items-center gap-1">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPeriod(p)}
              className={`text-[11px] font-semibold rounded-lg px-2.5 py-1.5 transition-all duration-200 ${
                period.key === p.key
                  ? 'glass-glow bg-accent-teal/12 text-accent-teal border border-accent-teal/30'
                  : 'text-muted hover:text-body border border-transparent'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Trend chart — clip-path wipe reveal (GPU-cheap, no pathLength jank) */}
      <div className="mt-5 h-[150px] w-full">
        {pts.length > 1 ? (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            // Fade the stale period's chart while the new one loads, so the
            // wipe-in never reads as "wrong graph drawn first, then redrawn"
            className={`w-full h-full overflow-visible transition-opacity duration-200 ${loading ? 'opacity-25' : 'opacity-100'}`}
          >
            <defs>
              <linearGradient id="nw-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={stroke} stopOpacity="0.18" />
                <stop offset="100%" stopColor={stroke} stopOpacity="0" />
              </linearGradient>
              <clipPath id="nw-reveal">
                <motion.rect
                  key={revealKey}
                  x="0" y="0" height={H}
                  initial={reduced ? { width: W } : { width: 0 }}
                  animate={{ width: W }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                />
              </clipPath>
            </defs>
            <g clipPath="url(#nw-reveal)">
              <path d={areaPath} fill="url(#nw-fill)" />
              <path d={linePath} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </g>
          </svg>
        ) : (
          <div className="h-full flex items-center justify-center text-subtle text-[11px]">
            {loading ? 'Loading trend…' : 'Not enough history yet'}
          </div>
        )}
      </div>
    </motion.div>
  )
}
