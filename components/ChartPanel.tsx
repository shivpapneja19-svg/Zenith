'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, ReferenceLine,
} from 'recharts'
import { fetchChart } from '@/app/lib/api'
import StockLogo from './StockLogo'
import StockIntel from './StockIntel'

// ── Types ─────────────────────────────────────────────────────────────────────

type ChartPoint = { t: string; o: number; h: number; l: number; c: number; v: number }
type ChartData  = { ticker: string; label: string; period: string; points: ChartPoint[] }

export type AssetInfo = {
  ticker: string
  label: string
  category: string
  price: number
  day_change_pct: number
  week_change_pct: number | null // null = unknown, line is hidden
  signal: 'risk-on' | 'risk-off' | 'neutral' | 'strong-buy' | 'buy' | 'hold' | 'watch' | 'sell'
}

type Props = {
  asset: AssetInfo | null
  onClose: () => void
  onNews?: (id: number) => void
}

// ── Constants ─────────────────────────────────────────────────────────────────

const PERIODS = ['1d', '5d', '1mo', '3mo', '1y'] as const
type Period = typeof PERIODS[number]

const PERIOD_LABEL: Record<Period, string> = {
  '1d': '1D', '5d': '5D', '1mo': '1M', '3mo': '3M', '1y': '1Y',
}

const CAT_ICON: Record<string, string> = {
  equity: '📈', bond: '🏛', commodity: '🥇',
  crypto: '₿', fx: '💱', volatility: '⚡',
}

// ── Custom tooltip ────────────────────────────────────────────────────────────

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload as ChartPoint
  const date = new Date(d.t)
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
  return (
    <div className="bg-panel border border-border-base rounded-lg px-3 py-2.5 shadow-xl text-[9px] font-mono">
      <div className="text-muted mb-1.5">{date.toLocaleString()}</div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
        <span className="text-subtle">Open</span>  <span className="text-bright">{fmt(d.o)}</span>
        <span className="text-subtle">High</span>  <span className="text-gain">{fmt(d.h)}</span>
        <span className="text-subtle">Low</span>   <span className="text-loss">{fmt(d.l)}</span>
        <span className="text-subtle">Close</span> <span className="text-bright font-bold">{fmt(d.c)}</span>
      </div>
    </div>
  )
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function ChartPanel({ asset, onClose, onNews }: Props) {
  const [period,    setPeriod]  = useState<Period>('1mo')
  const [chartData, setChart]   = useState<ChartData | null>(null)
  const [loading,   setLoading] = useState(false)
  const cache = useRef<Record<string, ChartData>>({})

  const load = useCallback(async (ticker: string, p: Period) => {
    const key = `${ticker}:${p}`
    const cached = cache.current[key]
    if (cached) { setChart(cached); setLoading(false); return }
    setLoading(true)
    // Keep the previous chart visible while the new one loads (no blank flash)
    try {
      const data = await fetchChart(ticker, p)
      cache.current[key] = data
      setChart(data)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (asset) {
      setPeriod('1mo')
      load(asset.ticker, '1mo')
    }
  }, [asset?.ticker])

  useEffect(() => {
    if (asset) load(asset.ticker, period)
  }, [period])

  // Keyboard close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  if (!asset) return null

  // Derived chart values
  const points  = chartData?.points ?? []
  const closes  = points.map((p) => p.c)
  const minC    = closes.length ? Math.min(...closes) : 0
  const maxC    = closes.length ? Math.max(...closes) : 0
  const first   = closes[0] ?? asset.price
  const last    = closes[closes.length - 1] ?? asset.price
  const pctChng = first ? ((last - first) / first) * 100 : 0
  const isUp    = pctChng >= 0
  const lineColor = isUp ? '#00d4aa' : '#ef4444'
  const padding   = (maxC - minC) * 0.05

  // X-axis formatter
  const xFmt = (t: string) => {
    const d = new Date(t)
    if (period === '1d') return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    if (period === '5d') return d.toLocaleDateString([], { weekday: 'short' })
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
  }

  const dayColor   = asset.day_change_pct  >= 0 ? 'text-gain' : 'text-loss'
  const weekColor  = (asset.week_change_pct ?? 0) >= 0 ? 'text-gain' : 'text-loss'
  const signalStyle: Record<string, string> = {
    'risk-on':    'bg-gain/10 border-gain/30 text-gain',
    'risk-off':   'bg-loss/10 border-loss/30 text-loss',
    'neutral':    'bg-hover border-border-base text-muted',
    // Signal-engine badges — same rating shown next to the holding
    'strong-buy': 'bg-gain/10 border-gain/30 text-gain',
    'buy':        'bg-gain/10 border-gain/30 text-gain',
    'hold':       'bg-amber-400/10 border-amber-400/30 text-amber-400',
    'watch':      'bg-hover border-border-base text-muted',
    'sell':       'bg-loss/10 border-loss/30 text-loss',
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-40 transition-opacity"
        onClick={onClose}
      />

      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-[480px] bg-panel border-l border-border-base z-50 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-base flex items-start justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-card border border-border-base flex items-center justify-center flex-shrink-0">
              <StockLogo ticker={asset.ticker} size={26} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-bright text-[14px] font-bold">{asset.label}</span>
                <span className={`text-[7px] font-bold uppercase border rounded px-1.5 py-0.5 ${signalStyle[asset.signal]}`}>
                  {asset.signal}
                </span>
              </div>
              <span className="text-muted text-[9px] font-mono">{asset.ticker}</span>
              <div className="text-subtle text-[8px] mt-0.5">Technical signal (RSI, momentum, trend) — not a recommendation</div>
            </div>
          </div>
          <button onClick={onClose}
            className="text-muted hover:text-label text-lg leading-none mt-0.5 transition-colors">
            ✕
          </button>
        </div>

        {/* Price row */}
        <div className="px-5 py-4 border-b border-border-base flex items-end gap-5 flex-shrink-0">
          <div>
            <div className="font-mono text-[28px] font-bold text-bright leading-none">
              ${asset.price > 1000
                ? asset.price.toLocaleString('en-US', { maximumFractionDigits: 0 })
                : asset.price.toFixed(2)}
            </div>
            <div className="text-subtle text-[8px] mt-1">current price</div>
          </div>
          <div className="pb-1">
            <div className={`font-mono text-[13px] font-bold ${dayColor}`}>
              {asset.day_change_pct >= 0 ? '+' : ''}{asset.day_change_pct.toFixed(2)}% today
            </div>
            {asset.week_change_pct != null && (
              <div className={`font-mono text-[10px] ${weekColor}`}>
                {asset.week_change_pct >= 0 ? '+' : ''}{asset.week_change_pct.toFixed(2)}% this week
              </div>
            )}
          </div>
          {chartData && (
            <div className="ml-auto pb-1 text-right">
              <div className={`font-mono text-[13px] font-bold ${isUp ? 'text-gain' : 'text-loss'}`}>
                {pctChng >= 0 ? '+' : ''}{pctChng.toFixed(2)}%
              </div>
              <div className="text-subtle text-[8px]">{PERIOD_LABEL[period]} return</div>
            </div>
          )}
        </div>

        {/* Period tabs */}
        <div className="px-5 pt-3.5 pb-2 flex gap-1.5 flex-shrink-0">
          {PERIODS.map((p) => (
            <button key={p} onClick={() => setPeriod(p)}
              className={`glass-btn px-3 py-1.5 rounded-md text-[9px] font-bold uppercase tracking-wide transition-colors border
                ${period === p
                  ? 'bg-accent-blue/10 border-accent-blue/40 text-accent-blue'
                  : 'border-border-base text-muted hover:text-label hover:border-border-hover'
                }`}>
              {PERIOD_LABEL[p]}
            </button>
          ))}
        </div>

        {/* Scrollable body: chart + stats + intel */}
        <div className="flex-1 min-h-0 overflow-y-auto">
        {/* Chart */}
        <div className="h-[260px] px-2 pb-2">
          {loading ? (
            <div className="h-full flex items-center justify-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-6 h-6 border-2 border-accent-blue border-t-transparent rounded-full animate-spin" />
                <span className="text-muted text-[9px] font-sans">Loading chart…</span>
              </div>
            </div>
          ) : points.length === 0 ? (
            <div className="h-full flex items-center justify-center text-muted text-[10px] font-sans">
              No chart data available
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <defs>
                  <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={lineColor} stopOpacity={0.2} />
                    <stop offset="95%" stopColor={lineColor} stopOpacity={0}   />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#1f2937"
                  vertical={false}
                />
                <XAxis
                  dataKey="t"
                  tickFormatter={xFmt}
                  tick={{ fill: '#6b7280', fontSize: 8, fontFamily: 'monospace' }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={40}
                />
                <YAxis
                  domain={[minC - padding, maxC + padding]}
                  tick={{ fill: '#6b7280', fontSize: 8, fontFamily: 'monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  tickFormatter={(v) => v > 999 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : v.toFixed(2)}
                />
                <Tooltip content={<ChartTooltip />} />
                <ReferenceLine
                  y={first}
                  stroke="#374151"
                  strokeDasharray="4 4"
                  strokeWidth={1}
                />
                <Area
                  type="monotone"
                  dataKey="c"
                  stroke={lineColor}
                  strokeWidth={1.5}
                  fill="url(#chartGradient)"
                  dot={false}
                  activeDot={{ r: 3, fill: lineColor, stroke: '#0f1117', strokeWidth: 2 }}
                  animationDuration={500}
                  animationEasing="ease-out"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Stats footer */}
        {points.length > 0 && (
          <div className="px-5 py-3.5 border-t border-border-base flex gap-5">
            {[
              { label: 'Period High', value: maxC.toFixed(2), color: 'text-gain'   },
              { label: 'Period Low',  value: minC.toFixed(2), color: 'text-loss'   },
              { label: 'Last Close', value: last.toFixed(2), color: 'text-bright'  },
              { label: 'Data Points', value: points.length.toString(), color: 'text-muted' },
            ].map(({ label, value, color }) => (
              <div key={label}>
                <div className="text-subtle text-[7px] uppercase tracking-[1px]">{label}</div>
                <div className={`font-mono text-[11px] font-bold mt-0.5 ${color}`}>{value}</div>
              </div>
            ))}
          </div>
        )}

        {/* Contextual intelligence: AI take + recent news for this stock */}
        <div className="border-t border-border-base">
          <StockIntel ticker={asset.ticker} onNews={onNews} />
        </div>
        </div>
      </div>
    </>
  )
}
