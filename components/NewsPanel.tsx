'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AreaChart, Area, ResponsiveContainer, Tooltip } from 'recharts'
import { streamNewsAnalysis, fetchChart, fetchPositions, fetchWatchlist } from '@/app/lib/api'

// ── Types ─────────────────────────────────────────────────────────────────────

export type NewsItem = {
  id: number
  ticker: string
  headline: string
  source: string
  url: string
  impact: string
  macroVector: string
  ago: string
  affectedTickers: string[]
  relevant?: boolean
}

type SparkData = {
  ticker: string
  points: { c: number }[]
  price: number
  changePct: number
}

type SparkPeriod = '1d' | '5d' | '1mo' | '3mo'
const SPARK_PERIODS: { value: SparkPeriod; label: string; desc: string }[] = [
  { value: '1d',  label: 'Today', desc: "Today's intraday reaction" },
  { value: '5d',  label: '1W',    desc: 'Past 5 trading days'       },
  { value: '1mo', label: '1M',    desc: 'Past month'                },
  { value: '3mo', label: '3M',    desc: 'Past quarter'              },
]

type Props = {
  item: NewsItem | null
  onClose: () => void
}

// ── Style maps ────────────────────────────────────────────────────────────────

const IMPACT_META: Record<string, { label: string; dot: string; text: string; glow: string }> = {
  high:   { label: 'High Impact', dot: 'bg-amber-400',   text: 'text-amber-400',   glow: 'shadow-[0_0_18px_rgba(251,191,36,0.2)]'  },
  medium: { label: 'Medium',      dot: 'bg-accent-blue', text: 'text-accent-blue', glow: 'shadow-[0_0_18px_rgba(74,158,255,0.15)]' },
  low:    { label: 'Low',         dot: 'bg-subtle',      text: 'text-subtle',      glow: '' },
}

const VECTOR_META: Record<string, { label: string; badge: string; border: string; tickerDir: 'up' | 'down' | 'neutral' }> = {
  'hawkish':  { label: 'HAWKISH',  badge: 'bg-loss/10 border-loss/30 text-loss',    border: 'border-loss/20',        tickerDir: 'down'    },
  'dovish':   { label: 'DOVISH',   badge: 'bg-gain/10 border-gain/30 text-gain',    border: 'border-gain/20',        tickerDir: 'up'      },
  'risk-on':  { label: 'RISK-ON',  badge: 'bg-gain/10 border-gain/30 text-gain',    border: 'border-gain/20',        tickerDir: 'up'      },
  'risk-off': { label: 'RISK-OFF', badge: 'bg-loss/10 border-loss/30 text-loss',    border: 'border-loss/20',        tickerDir: 'down'    },
  'neutral':  { label: 'NEUTRAL',  badge: 'bg-hover border-border-base text-muted', border: 'border-border-base',    tickerDir: 'neutral' },
}

const DIR_STYLE: Record<string, { label: string; color: string; bg: string; border: string; arrow: string }> = {
  up:      { label: 'Bullish pressure', color: 'text-gain', bg: 'bg-gain/8', border: 'border-gain/25',      arrow: '▲' },
  down:    { label: 'Bearish pressure', color: 'text-loss', bg: 'bg-loss/8', border: 'border-loss/25',      arrow: '▼' },
  neutral: { label: 'Neutral exposure', color: 'text-muted', bg: 'bg-hover', border: 'border-border-base',  arrow: '–' },
}

// Drip config — 1 char per tick at 38ms ≈ 26 chars/sec, feels like a fast typist
const DRIP_MS    = 38
const DRIP_CHARS = 1

// ── Mini sparkline tooltip ────────────────────────────────────────────────────

function SparkTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-panel border border-border-base rounded px-2 py-1 text-[8px] font-mono text-bright shadow-lg">
      {payload[0].value.toFixed(2)}
    </div>
  )
}

// ── Sparkline card ────────────────────────────────────────────────────────────

function SparkCard({ ticker, spark, dir, periodLabel }: {
  ticker: string
  spark: SparkData | null
  dir: 'up' | 'down' | 'neutral'
  periodLabel: string
}) {
  const style = DIR_STYLE[dir]
  const isUp  = spark ? spark.changePct >= 0 : dir === 'up'
  const line  = isUp ? '#00d4aa' : '#ef4444'

  return (
    <div className={`rounded-xl border ${style.border} ${style.bg} overflow-hidden`} style={{ minWidth: 148 }}>
      {/* Top row */}
      <div className="px-3 pt-2.5 pb-1 flex items-center justify-between">
        <div>
          <div className="font-mono text-[11px] font-bold text-bright">{ticker}</div>
          {spark ? (
            <div className={`font-mono text-[9px] ${spark.changePct >= 0 ? 'text-gain' : 'text-loss'}`}>
              {spark.changePct >= 0 ? '+' : ''}{spark.changePct.toFixed(2)}%
              <span className="text-subtle font-sans ml-1">{periodLabel}</span>
            </div>
          ) : (
            <div className="text-subtle text-[8px]">loading…</div>
          )}
        </div>
        <div className="text-right">
          {dir !== 'neutral' && (
            <span className={`text-[9px] font-bold ${style.color}`}>{style.arrow}</span>
          )}
          {spark && (
            <div className="text-subtle text-[8px] font-mono mt-0.5">
              {spark.price > 999
                ? spark.price.toLocaleString('en-US', { maximumFractionDigits: 0 })
                : spark.price.toFixed(2)}
            </div>
          )}
        </div>
      </div>

      {/* Sparkline */}
      <div className="h-[44px] w-full">
        {spark && spark.points.length > 4 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={spark.points} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id={`sg-${ticker}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={line} stopOpacity={0.25} />
                  <stop offset="95%" stopColor={line} stopOpacity={0}    />
                </linearGradient>
              </defs>
              <Tooltip content={<SparkTooltip />} />
              <Area
                type="monotone"
                dataKey="c"
                stroke={line}
                strokeWidth={1.5}
                fill={`url(#sg-${ticker})`}
                dot={false}
                activeDot={{ r: 2, fill: line, stroke: '#0f1117', strokeWidth: 1.5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center">
            <div className="w-4 h-4 border border-border-base border-t-transparent rounded-full animate-spin opacity-40" />
          </div>
        )}
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export default function NewsPanel({ item, onClose }: Props) {
  const [analysis,    setAnalysis]    = useState('')
  const [streaming,   setStreaming]   = useState(false)
  const [sparks,      setSparks]      = useState<Record<string, SparkData>>({})
  const [portTickers, setPortTickers] = useState<string[]>([])
  const [sparkPeriod, setSparkPeriod] = useState<SparkPeriod>('1d')

  const queueRef      = useRef('')
  const fetchDoneRef  = useRef(false)
  const dripRef       = useRef<ReturnType<typeof setInterval> | null>(null)
  // "Show full reply": bypass the typewriter, render chunks as they land
  const skipDripRef   = useRef(false)
  const [skipped, setSkipped] = useState(false)
  // Only the newest analysis run may write — kills StrictMode double-streams
  // that interleave two responses into garbled text.
  const genRef        = useRef(0)

  const stopDrip = useCallback(() => {
    if (dripRef.current) { clearInterval(dripRef.current); dripRef.current = null }
  }, [])

  const startDrip = useCallback(() => {
    if (dripRef.current) clearInterval(dripRef.current)
    dripRef.current = setInterval(() => {
      if (queueRef.current.length === 0) {
        if (fetchDoneRef.current) { stopDrip(); setStreaming(false) }
        return
      }
      const take = skipDripRef.current ? queueRef.current.length : DRIP_CHARS
      const chars = queueRef.current.slice(0, take)
      queueRef.current = queueRef.current.slice(take)
      setAnalysis((prev) => prev + chars)
    }, DRIP_MS)
  }, [stopDrip])

  const runAnalysis = useCallback(async (id: number) => {
    const gen = ++genRef.current
    setAnalysis('')
    setStreaming(true)
    queueRef.current     = ''
    fetchDoneRef.current = false
    skipDripRef.current  = false
    setSkipped(false)
    startDrip()
    try {
      for await (const chunk of streamNewsAnalysis(id)) {
        if (genRef.current !== gen) return // superseded by a newer run
        queueRef.current += chunk
      }
    } catch (e) {
      console.error(e)
    } finally {
      if (genRef.current === gen) fetchDoneRef.current = true
    }
  }, [startDrip])

  // Load sparklines — always use portfolio positions, SPACEX skipped (no exchange data)
  const loadSparks = useCallback(async (tickers: string[], period: SparkPeriod = '1mo') => {
    setSparks({})
    const publicTickers = tickers.filter((t) => t !== 'SPACEX')
    const results = await Promise.allSettled(
      publicTickers.map((t) => fetchChart(t, period))
    )
    const map: Record<string, SparkData> = {}
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') {
        const data = r.value
        const points = data.points as { c: number }[]
        const price     = points.length ? points[points.length - 1].c : 0
        const first     = points.length ? points[0].c : price
        const changePct = first ? ((price - first) / first) * 100 : 0
        map[publicTickers[i]] = { ticker: publicTickers[i], points, price, changePct }
      }
    })
    setSparks(map)
  }, [])

  useEffect(() => {
    stopDrip()
    if (item) {
      runAnalysis(item.id)
      // Load portfolio positions then fetch sparklines for all of them
      setSparkPeriod('1d')
      Promise.allSettled([fetchPositions(), fetchWatchlist()])
        .then(([posRes, wlRes]) => {
          const pos = posRes.status === 'fulfilled' ? posRes.value.map((p: { ticker: string }) => p.ticker) : []
          const wl = wlRes.status === 'fulfilled' ? wlRes.value.map((w: { ticker: string }) => w.ticker) : []
          let tickers = [...new Set([...pos, ...wl])]
          if (tickers.length === 0) {
            // Nothing followed yet: chart the story's own tickers
            tickers = [...new Set([item.ticker, ...(item.affectedTickers ?? [])])].filter(t => t && t !== 'SPACEX')
          }
          setPortTickers(tickers)
          loadSparks(tickers, '1d')
        })
        .catch(console.error)
    }
    return stopDrip
  }, [item?.id])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  const impact   = IMPACT_META[item?.impact ?? 'low']         ?? IMPACT_META.low
  const vector   = VECTOR_META[item?.macroVector ?? 'neutral'] ?? VECTOR_META.neutral
  const dirStyle = DIR_STYLE[vector.tickerDir]

  // AnimatePresence keeps the panel mounted through the exit animation
  return (
    <AnimatePresence>
      {item && (
      <motion.div
        key="news-backdrop"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-[3px] z-40" onClick={onClose}
      />
      )}
      {item && (
      <motion.div
        key="news-panel"
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className={`fixed right-0 top-0 h-full w-[520px] bg-panel border-l ${vector.border} z-50 flex flex-col shadow-2xl ${impact.glow} overflow-hidden`}>

        {/* ── Header ── */}
        <div className="px-5 pt-5 pb-4 border-b border-border-base flex-shrink-0">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${impact.dot} ${item.impact === 'high' ? 'animate-pulse' : ''}`} />
                <span className={`text-[9px] font-bold uppercase tracking-[1px] ${impact.text}`}>{impact.label}</span>
              </div>
              <span className={`text-[7px] font-bold uppercase tracking-wide border rounded px-2 py-0.5 ${vector.badge}`}>
                {vector.label}
              </span>
              <span className="text-subtle text-[8px] font-mono bg-hover border border-border-base rounded px-1.5 py-0.5">
                {item.ticker}
              </span>
            </div>
            <button onClick={onClose}
              className="text-muted hover:text-label text-lg leading-none flex-shrink-0 transition-colors mt-0.5">
              ✕
            </button>
          </div>

          <h2 className="text-bright text-[13px] font-bold leading-[1.45] font-sans mb-2">
            {item.headline}
          </h2>

          <div className="flex items-center gap-3">
            <span className="text-muted text-[9px] font-sans">{item.source}</span>
            <span className="text-subtle text-[8px]">·</span>
            <span className="text-subtle text-[8px]">{item.ago}</span>
            {item.url && (
              <>
                <span className="text-subtle text-[8px]">·</span>
                <a href={item.url} target="_blank" rel="noopener noreferrer"
                  className="text-accent-blue text-[9px] hover:underline flex items-center gap-1">
                  Read article ↗
                </a>
              </>
            )}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">

          {/* ── Sparkline cards ── */}
          <div className="px-5 py-4 border-b border-border-base">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">
                  {SPARK_PERIODS.find((p) => p.value === sparkPeriod)?.desc ?? 'Price History'}
                </span>
                {item.affectedTickers.length > 0 && (
                  <span className={`text-[7px] font-bold px-1.5 py-0.5 rounded border ${dirStyle.bg} ${dirStyle.border} ${dirStyle.color}`}>
                    {dirStyle.arrow} {dirStyle.label} on {item.affectedTickers.join(', ')}
                  </span>
                )}
              </div>
              {/* Period toggle */}
              <div className="flex gap-1 flex-shrink-0">
                {SPARK_PERIODS.map(({ value, label }) => (
                  <button key={value}
                    onClick={() => { setSparkPeriod(value); loadSparks(portTickers, value) }}
                    className={`px-2 py-0.5 rounded text-[8px] font-bold transition-colors border
                      ${sparkPeriod === value
                        ? 'bg-accent-blue/15 border-accent-blue/40 text-accent-blue'
                        : 'bg-transparent border-border-base text-muted hover:text-label'
                      }`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {portTickers.filter((t) => t !== 'SPACEX').length === 0 ? (
              <div className="flex gap-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="rounded-xl border border-border-base bg-hover animate-pulse"
                    style={{ minWidth: 140, height: 88 }} />
                ))}
              </div>
            ) : (
              <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                {portTickers.filter((t) => t !== 'SPACEX').map((ticker) => {
                  const isAffected = item.affectedTickers.includes(ticker)
                  const dir = isAffected ? vector.tickerDir : 'neutral'
                  const periodLabel = SPARK_PERIODS.find((p) => p.value === sparkPeriod)?.label ?? '1M'
                  return (
                    <SparkCard
                      key={ticker}
                      ticker={ticker}
                      spark={sparks[ticker] ?? null}
                      dir={dir}
                      periodLabel={periodLabel}
                    />
                  )
                })}
              </div>
            )}
          </div>

          {/* ── AI Analysis ── */}
          <div className="px-5 py-4 border-b border-border-base">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-[9px]">⬡</span>
              <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Portfolio Take</span>
              {streaming && (
                <div className="flex items-center gap-1 ml-1">
                  {[0, 150, 300].map((d) => (
                    <span key={d} className="w-1 h-1 rounded-full bg-accent-blue animate-bounce"
                      style={{ animationDelay: `${d}ms` }} />
                  ))}
                </div>
              )}
            </div>

            <div className="bg-card border border-border-base rounded-xl p-4 min-h-[100px]">
              {analysis.length === 0 && streaming ? (
                <div className="flex items-center gap-2.5">
                  <div className="flex gap-1">
                    {[0, 150, 300].map((d) => (
                      <span key={d} className="w-1.5 h-1.5 rounded-full bg-accent-blue/60 animate-bounce"
                        style={{ animationDelay: `${d}ms` }} />
                    ))}
                  </div>
                  <span className="text-subtle text-[9px] font-sans">Thinking through your positions…</span>
                </div>
              ) : (
                <>
                  <p className="text-body text-[11px] leading-[1.75] font-sans whitespace-pre-wrap">
                    {analysis}
                    {streaming && (
                      <span className="inline-block w-[2px] h-[11px] bg-accent-blue ml-0.5 animate-pulse align-middle" />
                    )}
                  </p>
                  {streaming && !skipped && (
                    <div className="flex justify-end mt-2">
                      <button
                        onClick={() => { skipDripRef.current = true; setSkipped(true) }}
                        className="flex items-center gap-1.5 text-muted hover:text-body text-[9px] font-medium bg-panel border border-border-base hover:border-border-hover rounded-full px-2.5 py-1 transition-colors"
                      >
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M13 5l7 7-7 7M4 5l7 7-7 7" />
                        </svg>
                        Show full reply
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* ── Macro context ── */}
          <div className="px-5 py-4">
            <div className="text-label text-[9px] font-semibold uppercase tracking-[1.5px] mb-3">Macro Context</div>
            <div className={`rounded-xl border p-4 ${vector.border}`}>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Vector',   value: vector.label },
                  { label: 'Impact',   value: impact.label },
                  { label: 'Affects',  value: item.affectedTickers.length > 0 ? item.affectedTickers.join(', ') : 'No direct exposure' },
                  { label: 'Source',   value: item.source },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <div className="text-subtle text-[7px] uppercase tracking-[1px]">{label}</div>
                    <div className="text-label text-[10px] font-mono mt-0.5">{value}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>

        {/* ── Footer ── */}
        {item.url && (
          <div className="px-5 py-3.5 border-t border-border-base flex-shrink-0">
            <a href={item.url} target="_blank" rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-accent-blue/10 border border-accent-blue/30 text-accent-blue text-[10px] font-semibold hover:bg-accent-blue/15 transition-colors">
              Read full article on {item.source} ↗
            </a>
          </div>
        )}
      </motion.div>
      )}
    </AnimatePresence>
  )
}
