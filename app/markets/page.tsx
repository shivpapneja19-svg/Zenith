'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { fetchTrending, fetchWatchlist, addToWatchlist, removeFromWatchlist, fetchNewsById, type TrendingStock, type WatchlistQuote } from '@/app/lib/api'
import ChartPanel, { type AssetInfo } from '@/components/ChartPanel'
import NewsPanel, { type NewsItem } from '@/components/NewsPanel'
import TickerSearch from '@/components/TickerSearch'
import CompareChart from '@/components/CompareChart'
import StockLogo from '@/components/StockLogo'
import { getMarketStatus } from '@/app/lib/marketClock'
import Sparkline from '@/components/Sparkline'

const EASE = [0.22, 1, 0.36, 1] as const

export default function MarketsPage() {
  const market = getMarketStatus()
  const marketNote =
    market.session === 'closed' ? 'Prices as of last close'
    : market.session === 'pre' ? 'Pre-market — official prices from last close'
    : market.session === 'post' ? 'After-hours moves not reflected'
    : null
  const [trending, setTrending] = useState<TrendingStock[]>([])
  const [watchlist, setWatchlist] = useState<WatchlistQuote[]>([])
  const [compare, setCompare] = useState<string[]>([])
  const [selected, setSelected] = useState<AssetInfo | null>(null)
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null)
  const [error, setError] = useState<string | null>(null)
  const compareRef = useRef<HTMLDivElement>(null)

  const openNews = (id: number) => fetchNewsById(id).then((n) => n && setSelectedNews(n)).catch(() => {})

  // Auto-scroll to the comparison the moment a 2nd stock is selected
  const prevCompareLen = useRef(0)
  useEffect(() => {
    if (compare.length >= 2 && prevCompareLen.current < 2) {
      setTimeout(() => compareRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120)
    }
    prevCompareLen.current = compare.length
  }, [compare.length])

  const loadWatchlist = () => fetchWatchlist().then(setWatchlist).catch(() => {})

  useEffect(() => {
    fetchTrending(8).then(setTrending).catch(() => {})
    loadWatchlist()
    const t = setInterval(loadWatchlist, 60_000)
    return () => clearInterval(t)
  }, [])

  const openChart = (ticker: string, label: string, price: number, dc: number) =>
    setSelected({ ticker, label, category: 'equity', price, day_change_pct: dc, week_change_pct: null, signal: dc >= 0 ? 'risk-on' : 'risk-off' })

  const addStock = async (symbol: string) => {
    setError(null)
    try {
      const q = await addToWatchlist(symbol)
      setWatchlist((prev) => [...prev, q])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add')
    }
  }
  const removeStock = async (t: string) => {
    await removeFromWatchlist(t)
    setWatchlist((prev) => prev.filter((i) => i.ticker !== t))
    setCompare((prev) => prev.filter((c) => c !== t))
  }
  const toggleCompare = (t: string) =>
    setCompare((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t].slice(-5)))

  return (
    <div className="overflow-y-auto h-full">
      <div className="max-w-3xl mx-auto px-6 sm:px-8 py-10 flex flex-col gap-9">
        {/* Header */}
        <div>
          <h1 className="text-bright text-[18px] font-semibold">Markets</h1>
          <p className="text-muted text-[12px] mt-1">Trending stocks, your watchlist, and side-by-side compare.</p>
        </div>

        {/* Trending */}
        <div>
          <div className="flex items-center gap-2.5 mb-3">
            <span className="text-label text-[12px]">Trending today</span>
            <span className="text-accent-teal text-[10px] bg-accent-teal/10 border border-accent-teal/25 rounded-md px-2 py-0.5">Most active</span>
            {marketNote && <span className="text-subtle text-[10px] ml-auto">{marketNote}</span>}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {trending.length === 0
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="bg-card border border-border-base rounded-2xl h-[118px] animate-pulse" />
                ))
              : trending.slice(0, 8).map((s, i) => {
                  const up = s.change_pct >= 0
                  return (
                    <motion.button
                      key={s.symbol}
                      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04, duration: 0.35, ease: EASE }}
                      onClick={() => openChart(s.symbol, s.name, s.price, s.change_pct)}
                      className="glass-depth border border-border-base rounded-2xl p-3.5 text-left hover:border-border-hover transition-colors"
                    >
                      <div className="flex items-center gap-2 mb-2.5">
                        <StockLogo ticker={s.symbol} size={22} />
                        <span className="text-bright text-[12px] font-semibold font-mono truncate">{s.symbol}</span>
                      </div>
                      <Sparkline data={s.spark} color={up ? 'var(--color-gain)' : 'var(--color-loss)'} width={140} height={26} />
                      <div className="text-body text-[13px] font-mono tabular-nums mt-2">${s.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                      <div className={`text-[11px] font-medium tabular-nums ${up ? 'text-gain' : 'text-loss'}`}>{up ? '+' : ''}{s.change_pct.toFixed(2)}%</div>
                    </motion.button>
                  )
                })}
          </div>
        </div>

        {/* Search */}
        <div>
          <TickerSearch onSelect={addStock} placeholder="Search any stock or ETF to follow or compare…" />
          {error && <p className="text-loss text-[10px] mt-1.5">{error}</p>}
        </div>

        {/* Watchlist w/ compare */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-label text-[12px]">Your watchlist</span>
            <span className="text-muted text-[11px]">
              {compare.length >= 2 ? `Comparing ${compare.length}` : 'Select 2+ to compare'}
            </span>
          </div>

          {watchlist.length === 0 ? (
            <p className="text-subtle text-[11px] py-4">Search above to start following stocks.</p>
          ) : (
            <div className="flex flex-col">
              {watchlist.map((item, i) => {
                const checked = compare.includes(item.ticker)
                const up = (item.day_change_pct ?? 0) >= 0
                return (
                  <motion.div
                    key={item.ticker}
                    initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03, duration: 0.3, ease: EASE }}
                    className="group glass-row flex items-center gap-3 py-3 border-b border-border-base/60 last:border-0 -mx-2 px-2 rounded-lg"
                  >
                    <button
                      onClick={() => toggleCompare(item.ticker)}
                      aria-label={`Compare ${item.ticker}`}
                      className={`w-[18px] h-[18px] rounded-md border flex items-center justify-center transition-colors flex-shrink-0 ${
                        checked ? 'bg-accent-teal border-accent-teal' : 'border-border-hover hover:border-accent-teal/60'
                      }`}
                    >
                      {checked && (
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3"><path d="M5 13l4 4L19 7" /></svg>
                      )}
                    </button>
                    <button onClick={() => openChart(item.ticker, item.ticker, item.price ?? 0, item.day_change_pct ?? 0)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                      <StockLogo ticker={item.ticker} size={26} />
                      <span className="text-bright text-[13px] font-semibold font-mono">{item.ticker}</span>
                      <span className="ml-auto text-body text-[13px] font-mono tabular-nums">
                        {item.price != null ? `$${item.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                      </span>
                      <span className={`text-[12px] font-medium tabular-nums w-16 text-right ${up ? 'text-gain' : 'text-loss'}`}>
                        {item.day_change_pct != null ? `${up ? '+' : ''}${item.day_change_pct.toFixed(2)}%` : ''}
                      </span>
                    </button>
                    <button
                      onClick={() => removeStock(item.ticker)}
                      aria-label={`Unfollow ${item.ticker}`}
                      className="text-subtle hover:text-loss text-[13px] opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                    >×</button>
                  </motion.div>
                )
              })}
            </div>
          )}
        </div>

        {/* Compare chart */}
        <div ref={compareRef}>
          <AnimatePresence>
            {compare.length >= 2 && (
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.5, ease: EASE }}
              >
                <CompareChart tickers={compare} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <ChartPanel asset={selected} onClose={() => setSelected(null)} onNews={openNews} />
      <NewsPanel item={selectedNews} onClose={() => setSelectedNews(null)} />
    </div>
  )
}
