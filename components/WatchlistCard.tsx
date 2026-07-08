'use client'

import { useEffect, useState } from 'react'
import StockLogo from './StockLogo'
import TickerSearch from './TickerSearch'
import {
  fetchWatchlist, addToWatchlist, removeFromWatchlist, type WatchlistQuote,
} from '@/app/lib/api'

type Props = {
  onSelect?: (quote: WatchlistQuote) => void
}

/**
 * Your Stocks: the user's watchlist with live quotes and search-to-add.
 * Rows are clickable: same full chart view as the cross-asset tiles.
 */
export default function WatchlistCard({ onSelect }: Props) {
  const [items, setItems] = useState<WatchlistQuote[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    fetchWatchlist().then(i => { setItems(i); setLoaded(true) }).catch(() => setLoaded(true))
    const t = setInterval(() => fetchWatchlist().then(setItems).catch(() => {}), 60_000)
    return () => clearInterval(t)
  }, [])

  const add = async (symbol: string) => {
    setError(null)
    try {
      const q = await addToWatchlist(symbol)
      setItems(prev => [...prev, q])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add ticker')
    }
  }

  const remove = async (t: string) => {
    await removeFromWatchlist(t)
    setItems(prev => prev.filter(i => i.ticker !== t))
  }

  return (
    <div className="bg-card border border-border-base rounded-xl overflow-visible">
      <div className="px-4 py-2.5 border-b border-border-base flex items-center gap-3">
        <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px] flex-shrink-0">
          Your Stocks
        </span>
        <span className="text-subtle text-[8px] flex-shrink-0">{items.length}/20</span>
        <div className="max-w-xs ml-auto w-full">
          <TickerSearch onSelect={add} placeholder="Search stocks & ETFs to follow…" />
        </div>
      </div>
      {error && <p className="px-4 py-1.5 text-loss text-[9px] font-sans">{error}</p>}

      {!loaded ? (
        <div className="px-4 py-5 text-center text-muted text-[10px] font-sans animate-pulse">Loading watchlist…</div>
      ) : items.length === 0 ? (
        <div className="px-4 py-6 text-center">
          <p className="text-subtle text-[10px] font-sans">
            No stocks yet. Search above to start following tickers — prices refresh every minute.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3">
          {items.map(item => (
            <div
              key={item.ticker}
              onClick={() => onSelect?.(item)}
              className={`px-4 py-3 border-b border-r border-hover flex items-center gap-2.5 group hover:bg-hover transition-colors ${onSelect ? 'cursor-pointer' : ''}`}
            >
              <StockLogo ticker={item.ticker} size={22} />
              <span className="text-bright text-[11px] font-bold font-mono">{item.ticker}</span>
              {onSelect && (
                <span className="text-subtle text-[7px] opacity-0 group-hover:opacity-100 transition-opacity">chart →</span>
              )}
              <div className="ml-auto text-right">
                <div className="text-body text-[11px] font-mono tabular-nums">
                  {item.price != null
                    ? `$${item.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : '—'}
                </div>
                {item.day_change_pct != null && (
                  <div className={`text-[9px] font-semibold tabular-nums ${item.day_change_pct >= 0 ? 'text-gain' : 'text-loss'}`}>
                    {item.day_change_pct >= 0 ? '+' : ''}{item.day_change_pct.toFixed(2)}%
                  </div>
                )}
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); remove(item.ticker) }}
                aria-label={`Unfollow ${item.ticker}`}
                className="text-subtle hover:text-loss text-[12px] opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
