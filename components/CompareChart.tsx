'use client'

import { useEffect, useState } from 'react'
import { fetchChart } from '@/app/lib/api'
import StockLogo from './StockLogo'

const SERIES_COLORS = ['#2dd4bf', '#5ba7ff', '#f59e0b', '#a78bfa', '#f87171']

type Series = { ticker: string; pct: number[]; total: number }

/**
 * Overlays several tickers' % return over a period so they're comparable
 * regardless of share price. Normalizes each to 0% at the start.
 */
export default function CompareChart({ tickers, period = '1mo' }: { tickers: string[]; period?: string }) {
  const [series, setSeries] = useState<Series[]>([])
  const [loading, setLoading] = useState(false)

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

  const W = 620, H = 150
  const allVals = series.flatMap((s) => s.pct)
  const min = allVals.length ? Math.min(...allVals) : 0
  const max = allVals.length ? Math.max(...allVals) : 0
  const range = max - min || 1
  const maxLen = Math.max(...series.map((s) => s.pct.length), 1)

  return (
    <div className="bg-card border border-border-base rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <span className="text-label text-[11px]">Comparing {series.length} stocks · 1 month</span>
      </div>

      {loading && series.length === 0 ? (
        <div className="h-[150px] flex items-center justify-center text-subtle text-[11px]">Loading comparison…</div>
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-[150px] overflow-visible">
            {/* zero baseline */}
            <line x1="0" y1={H - ((0 - min) / range) * H} x2={W} y2={H - ((0 - min) / range) * H} stroke="var(--color-border-base)" strokeWidth="1" strokeDasharray="4 4" />
            {series.map((s, si) => {
              const path = s.pct
                .map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (maxLen - 1)) * W).toFixed(1)},${(H - ((v - min) / range) * H).toFixed(1)}`)
                .join(' ')
              return <path key={s.ticker} d={path} fill="none" stroke={SERIES_COLORS[si % SERIES_COLORS.length]} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            })}
          </svg>

          <div className="flex flex-wrap gap-4 mt-3">
            {series.map((s, si) => (
              <span key={s.ticker} className="flex items-center gap-1.5 text-[12px]">
                <span className="w-2 h-2 rounded-full" style={{ background: SERIES_COLORS[si % SERIES_COLORS.length] }} />
                <StockLogo ticker={s.ticker} size={14} />
                <span className="text-body font-mono font-semibold">{s.ticker}</span>
                <span className={s.total >= 0 ? 'text-gain' : 'text-loss'}>
                  {s.total >= 0 ? '+' : ''}{s.total.toFixed(1)}%
                </span>
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
