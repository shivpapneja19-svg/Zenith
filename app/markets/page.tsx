'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { fetchCrossAssets } from '@/app/lib/api'
import ChartPanel, { type AssetInfo } from '@/components/ChartPanel'
import WatchlistCard from '@/components/WatchlistCard'
import StockLogo from '@/components/StockLogo'

type CrossAsset = {
  ticker: string
  label: string
  category: string
  price: number
  day_change_pct: number
  week_change_pct: number
  signal: 'risk-on' | 'risk-off' | 'neutral'
}

// Friendly names for the market snapshot — plain English, no jargon
const SNAPSHOT: { ticker: string; name: string }[] = [
  { ticker: 'SPY', name: 'S&P 500' },
  { ticker: 'QQQ', name: 'Nasdaq 100' },
  { ticker: 'DIA', name: 'Dow Jones' },
  { ticker: 'BTC-USD', name: 'Bitcoin' },
]

// VIX → plain-English market mood
function moodFromVix(vix: number | null): { label: string; detail: string; color: string } {
  if (vix == null) return { label: 'Unknown', detail: '', color: 'text-muted' }
  if (vix < 15) return { label: 'Calm', detail: 'Low volatility — markets are steady.', color: 'text-gain' }
  if (vix < 20) return { label: 'Cautious', detail: 'Some nerves, but nothing unusual.', color: 'text-amber-400' }
  if (vix < 30) return { label: 'Tense', detail: 'Elevated volatility — expect bigger swings.', color: 'text-loss' }
  return { label: 'Fearful', detail: 'High fear — markets are volatile.', color: 'text-loss' }
}

const EASE = [0.22, 1, 0.36, 1] as const

export default function MarketsPage() {
  const [assets, setAssets] = useState<CrossAsset[]>([])
  const [selected, setSelected] = useState<AssetInfo | null>(null)

  useEffect(() => {
    fetchCrossAssets().then(setAssets).catch(console.error)
  }, [])

  const byTicker = (t: string) => assets.find((a) => a.ticker === t)
  const vix = assets.find((a) => a.ticker === '^VIX')
  const mood = moodFromVix(vix?.price ?? null)

  const openChart = (a: CrossAsset, name: string) =>
    setSelected({
      ticker: a.ticker,
      label: name,
      category: a.category,
      price: a.price,
      day_change_pct: a.day_change_pct,
      week_change_pct: a.week_change_pct,
      signal: a.signal,
    })

  return (
    <div className="overflow-y-auto h-full">
      <div className="max-w-3xl mx-auto px-6 sm:px-8 py-10 flex flex-col gap-9">
        {/* Header */}
        <div>
          <h1 className="text-bright text-[18px] font-semibold">Markets</h1>
          <p className="text-muted text-[12px] mt-1">A calm read on the market and the stocks you follow.</p>
        </div>

        {/* Market mood */}
        <motion.div
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}
          className="flex items-baseline gap-3"
        >
          <span className="text-label text-[12px]">Market mood today:</span>
          <span className={`text-[18px] font-semibold ${mood.color}`}>{mood.label}</span>
          <span className="text-muted text-[12px]">{mood.detail}</span>
        </motion.div>

        {/* Snapshot grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {SNAPSHOT.map((s, i) => {
            const a = byTicker(s.ticker)
            const up = (a?.day_change_pct ?? 0) >= 0
            return (
              <motion.button
                key={s.ticker}
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05, duration: 0.4, ease: EASE }}
                onClick={() => a && openChart(a, s.name)}
                className="bg-card border border-border-base rounded-2xl p-4 text-left hover:border-border-hover transition-colors"
              >
                <div className="flex items-center gap-2 mb-3">
                  <StockLogo ticker={s.ticker} size={20} />
                  <span className="text-muted text-[11px]">{s.name}</span>
                </div>
                <div className="text-bright text-[16px] font-mono font-semibold tabular-nums">
                  {a ? a.price.toLocaleString(undefined, { maximumFractionDigits: a.price < 100 ? 2 : 0 }) : '—'}
                </div>
                <div className={`text-[11px] font-medium tabular-nums mt-0.5 ${up ? 'text-gain' : 'text-loss'}`}>
                  {a ? `${up ? '+' : ''}${a.day_change_pct.toFixed(2)}%` : ''}
                </div>
              </motion.button>
            )
          })}
        </div>

        {/* Your watchlist */}
        <WatchlistCard onSelect={(q) =>
          setSelected({
            ticker: q.ticker, label: q.ticker, category: 'equity',
            price: q.price ?? 0, day_change_pct: q.day_change_pct ?? 0, week_change_pct: 0,
            signal: (q.day_change_pct ?? 0) >= 0 ? 'risk-on' : 'risk-off',
          })
        } />
      </div>

      <ChartPanel asset={selected} onClose={() => setSelected(null)} />
    </div>
  )
}
