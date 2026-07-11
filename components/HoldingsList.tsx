'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import type { Position } from '@/data/mock'
import { fetchPositions, fetchNewsById } from '@/app/lib/api'
import StockLogo from './StockLogo'
import ChartPanel, { type AssetInfo } from './ChartPanel'
import NewsPanel, { type NewsItem } from './NewsPanel'

const SIGNAL_STYLE: Record<string, { label: string; cls: string }> = {
  'strong-buy': { label: 'Strong buy', cls: 'text-gain bg-gain/10 border-gain/25' },
  'buy':        { label: 'Buy',         cls: 'text-gain bg-gain/10 border-gain/25' },
  'hold':       { label: 'Hold',        cls: 'text-amber-400 bg-amber-400/10 border-amber-400/25' },
  'watch':      { label: 'Watch',       cls: 'text-muted bg-hover border-border-base' },
  'sell':       { label: 'Sell',        cls: 'text-loss bg-loss/10 border-loss/25' },
}
const FALLBACK = { label: 'Hold', cls: 'text-amber-400 bg-amber-400/10 border-amber-400/25' }

const EASE = [0.22, 1, 0.36, 1] as const

export default function HoldingsList() {
  const [positions, setPositions] = useState<Position[]>([])
  const [selected, setSelected] = useState<AssetInfo | null>(null)
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null)

  useEffect(() => {
    fetchPositions().then(setPositions).catch(console.error)
  }, [])

  const openNews = (id: number) => fetchNewsById(id).then((n) => n && setSelectedNews(n)).catch(() => {})

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <span className="text-label text-[12px]">Your stocks</span>
        <span className="text-muted text-[11px]">{positions.length} holdings</span>
      </div>

      <div className="flex flex-col">
        {positions.map((pos, i) => {
          const sig = SIGNAL_STYLE[pos.signal] ?? FALLBACK
          const num = parseFloat(pos.value.replace(/[$,]/g, '')) || 0
          return (
            <motion.button
              key={pos.ticker}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, duration: 0.35, ease: EASE }}
              onClick={() =>
                setSelected({
                  ticker: pos.ticker,
                  label: pos.company,
                  category: 'equity',
                  // num is the position's dollar value — divide out shares
                  price: pos.shares ? num / pos.shares : num,
                  day_change_pct: pos.dayChange,
                  week_change_pct: null,
                  // same signal-engine rating as the badge on this row
                  signal: pos.signal,
                })
              }
              className="group flex items-center gap-3.5 py-3 border-b border-border-base/60 last:border-0 text-left hover:bg-hover/40 -mx-2 px-2 rounded-lg transition-colors"
            >
              <StockLogo ticker={pos.ticker} size={30} />
              <div className="min-w-0">
                <div className="text-bright text-[13px] font-semibold font-mono">{pos.ticker}</div>
                <div className="text-muted text-[11px] truncate">{pos.company}</div>
              </div>

              <span className={`hidden sm:inline text-[9px] font-semibold border rounded-md px-1.5 py-0.5 ${sig.cls}`}>
                {sig.label}
              </span>

              <div className="ml-auto text-right">
                <div className="text-body text-[13px] font-mono tabular-nums">{pos.value}</div>
                <div className={`text-[11px] font-medium tabular-nums ${pos.dayChange >= 0 ? 'text-gain' : 'text-loss'}`}>
                  {pos.dayChange >= 0 ? '+' : ''}{pos.dayChange.toFixed(2)}%
                </div>
              </div>

              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                className="text-subtle opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </motion.button>
          )
        })}
      </div>

      <ChartPanel asset={selected} onClose={() => setSelected(null)} onNews={openNews} />
      <NewsPanel item={selectedNews} onClose={() => setSelectedNews(null)} />
    </div>
  )
}
