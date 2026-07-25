'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { fetchChart } from '@/app/lib/api'
import StockLogo from './StockLogo'

const SERIES_COLORS = ['#2dd4bf', '#5ba7ff', '#f59e0b', '#a78bfa', '#f87171']

type Series = { ticker: string; pct: number[]; total: number }

/**
 * Overlays several tickers' % return over a period, normalized to 0% at
 * the start so they're comparable regardless of share price. Interactive:
 * hover shows a crosshair and each stock's return at that moment.
 */
export default function CompareChart({ tickers, period = '1mo' }: { tickers: string[]; period?: string }) {
  const reduced = useReducedMotion()
  const [series, setSeries] = useState<Series[]>([])
  const [loading, setLoading] = useState(false)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (tickers.length < 2) { setSeries([]); return }
    setLoading(true)
    Promise.allSettled(tickers.map((t) => fetchChart(t, period)))
      .then((results) => {
        const out: Series[] = []
        results.forEach((r, i) => {
          if (r.status !== 'fulfilled') return
          const pts = (r.value.points as { c: number }[]).map((p) => p.c)
          if (pts.length < 2) return
          const base = pts[0] || 1
          const pct = pts.map((c) => ((c - base) / base) * 100)
          out.push({ ticker: tickers[i], pct, total: pct[pct.length - 1] })
        })
        setSeries(out)
      })
      .finally(() => setLoading(false))
  }, [tickers.join(','), period])

  if (tickers.length < 2) return null

  const W = 620, H = 160
  const allVals = series.flatMap((s) => s.pct)
  const min = allVals.length ? Math.min(...allVals) : 0
  const max = allVals.length ? Math.max(...allVals) : 0
  const range = max - min || 1
  const maxLen = Math.max(...series.map((s) => s.pct.length), 1)
  const zeroY = H - ((0 - min) / range) * H

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return
    const rel = (e.clientX - rect.left) / rect.width
    setHoverIdx(Math.max(0, Math.min(maxLen - 1, Math.round(rel * (maxLen - 1)))))
  }

  const hoverX = hoverIdx != null ? (hoverIdx / (maxLen - 1)) * W : 0

  return (
    <div className="glass-depth border border-border-base rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <span className="text-label text-[12px]">Comparing {series.length} stocks · 1 month</span>
        {hoverIdx != null && (
          <span className="text-subtle text-[10px]">hover to inspect</span>
        )}
      </div>

      {loading && series.length === 0 ? (
        <div className="h-[160px] flex items-center justify-center text-subtle text-[11px]">Loading comparison…</div>
      ) : (
        <>
          <div className="relative">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              className="w-full h-[160px] overflow-visible cursor-crosshair"
              onMouseMove={onMove}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <clipPath id="cmp-reveal">
                  <motion.rect
                    key={series.map((s) => s.ticker).join(',')}
                    x="0" y="0" height={H}
                    initial={reduced ? { width: W } : { width: 0 }}
                    animate={{ width: W }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                  />
                </clipPath>
              </defs>

              {/* zero baseline */}
              <line x1="0" y1={zeroY} x2={W} y2={zeroY} stroke="var(--color-border-base)" strokeWidth="1" strokeDasharray="4 4" />

              {/* series lines — draw in left-to-right whenever the set changes */}
              <g clipPath="url(#cmp-reveal)">
                {series.map((s, si) => {
                  const path = s.pct
                    .map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (maxLen - 1)) * W).toFixed(1)},${(H - ((v - min) / range) * H).toFixed(1)}`)
                    .join(' ')
                  return <path key={s.ticker} d={path} fill="none" stroke={SERIES_COLORS[si % SERIES_COLORS.length]} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                })}
              </g>

              {/* crosshair + points */}
              {hoverIdx != null && (
                <>
                  <line x1={hoverX} y1="0" x2={hoverX} y2={H} stroke="var(--color-border-hover)" strokeWidth="1" />
                  {series.map((s, si) => {
                    const v = s.pct[Math.min(hoverIdx, s.pct.length - 1)]
                    const y = H - ((v - min) / range) * H
                    return <circle key={s.ticker} cx={hoverX} cy={y} r="3.5" fill={SERIES_COLORS[si % SERIES_COLORS.length]} stroke="var(--color-page)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                  })}
                </>
              )}
            </svg>

            {/* Hover tooltip */}
            {hoverIdx != null && (
              <div
                className="absolute top-0 bg-panel border border-border-hover rounded-lg px-2.5 py-2 pointer-events-none shadow-xl"
                style={{ left: `calc(${(hoverX / W) * 100}% + ${hoverX / W < 0.5 ? 10 : -110}px)` }}
              >
                {series.map((s, si) => {
                  const v = s.pct[Math.min(hoverIdx, s.pct.length - 1)]
                  return (
                    <div key={s.ticker} className="flex items-center gap-1.5 text-[10px] whitespace-nowrap">
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: SERIES_COLORS[si % SERIES_COLORS.length] }} />
                      <span className="text-body font-mono font-semibold w-11">{s.ticker}</span>
                      <span className={v >= 0 ? 'text-gain' : 'text-loss'}>{v >= 0 ? '+' : ''}{v.toFixed(1)}%</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-4 mt-3">
            {series.map((s, si) => (
              <motion.span
                key={s.ticker}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + si * 0.08, duration: 0.3 }}
                className="flex items-center gap-1.5 text-[12px]"
              >
                <span className="w-2 h-2 rounded-full" style={{ background: SERIES_COLORS[si % SERIES_COLORS.length] }} />
                <StockLogo ticker={s.ticker} size={14} />
                <span className="text-body font-mono font-semibold">{s.ticker}</span>
                <span className={s.total >= 0 ? 'text-gain' : 'text-loss'}>
                  {s.total >= 0 ? '+' : ''}{s.total.toFixed(1)}%
                </span>
              </motion.span>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
