'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { fetchTrend, type PortfolioTrend } from '@/app/lib/api'
import AnimatedNumber from './anim/AnimatedNumber'

const PERIODS = [
  { key: '1w', label: '1W', api: '5d' },
  { key: '1m', label: '1M', api: '1mo' },
  { key: '3m', label: '3M', api: '3mo' },
  { key: '1y', label: '1Y', api: '1y' },
] as const

const EASE = [0.22, 1, 0.36, 1] as const

export default function NetWorthHero() {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(PERIODS[1])
  const [trend, setTrend] = useState<PortfolioTrend | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    fetchTrend(period.api)
      .then(setTrend)
      .catch(() => setTrend(null))
      .finally(() => setLoading(false))
  }, [period])

  const up = (trend?.change ?? 0) >= 0
  const stroke = up ? 'var(--color-gain)' : 'var(--color-loss)'

  // Build the SVG path from trend points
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

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE }}
    >
      <div className="text-label text-[12px] mb-1.5">Net worth</div>
      <div className="flex items-baseline gap-1 font-mono text-[clamp(2.5rem,6vw,3.4rem)] font-bold tracking-[-0.02em] text-bright leading-none">
        {loading && !trend ? (
          <span className="text-muted">—</span>
        ) : (
          <>
            $<AnimatedNumber value={endValue} format={(n) => Math.round(n).toLocaleString()} />
          </>
        )}
      </div>

      <div className="flex items-center flex-wrap gap-x-5 gap-y-1 mt-3">
        <span className={`text-[13px] font-medium ${up ? 'text-gain' : 'text-loss'}`}>
          {up ? '▲' : '▼'} ${dollars.toLocaleString(undefined, { maximumFractionDigits: 0 })} ({pct.toFixed(2)}%)
        </span>
        <span className="text-muted text-[12px]">this {period.label === '1W' ? 'week' : period.label === '1M' ? 'month' : period.label === '3M' ? 'quarter' : 'year'}</span>

        <div className="ml-auto flex items-center gap-1">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPeriod(p)}
              className={`text-[11px] font-semibold rounded-lg px-2.5 py-1 transition-colors ${
                period.key === p.key
                  ? 'bg-accent-teal/12 text-accent-teal border border-accent-teal/30'
                  : 'text-muted hover:text-body border border-transparent'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Trend chart */}
      <div className="mt-5 h-[150px] w-full">
        {pts.length > 1 ? (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-full overflow-visible">
            <defs>
              <linearGradient id="nw-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={stroke} stopOpacity="0.18" />
                <stop offset="100%" stopColor={stroke} stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={areaPath} fill="url(#nw-fill)" />
            <motion.path
              key={period.key + (up ? 'u' : 'd')}
              d={linePath}
              fill="none"
              stroke={stroke}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.9, ease: 'easeInOut' }}
            />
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
