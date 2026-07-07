'use client'

import { useEffect, useState } from 'react'
import ConnectBrokerButton from './ConnectBrokerButton'
import ZenithLogo from './ZenithLogo'
import StockLogo from './StockLogo'
import TickerSearch from './TickerSearch'
import { useAuth, isPaid } from '@/app/lib/AuthContext'
import { LANDING_URL } from '@/app/lib/config'
import {
  fetchWatchlist, addToWatchlist, removeFromWatchlist, type WatchlistQuote,
} from '@/app/lib/api'

const FEATURES = [
  { icon: '⚡', label: 'Live portfolio tracking', sub: 'Real-time prices across all your brokers' },
  { icon: '🧠', label: 'AI signal engine', sub: 'Buy/sell/hold signals with explainable reasoning' },
  { icon: '📰', label: 'Macro intelligence', sub: 'News classified by impact on your specific holdings' },
  { icon: '🤖', label: 'AI agents', sub: 'Portfolio Analyst, Market Researcher, Valuation Expert' },
]

function WatchlistPanel() {
  const [items, setItems] = useState<WatchlistQuote[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchWatchlist().then(setItems).catch(() => {})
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
    <div className="w-full max-w-md bg-card border border-border-base rounded-2xl overflow-visible">
      <div className="px-4 py-3 border-b border-border-base flex items-center justify-between">
        <span className="text-bright text-[11px] font-bold tracking-[0.5px]">WATCHLIST</span>
        <span className="text-subtle text-[9px]">{items.length}/20 · refreshes every minute</span>
      </div>

      <div className="px-4 py-2.5 border-b border-hover">
        <TickerSearch onSelect={add} />
      </div>
      {error && <p className="px-4 py-1.5 text-loss text-[9px]">{error}</p>}

      {items.length === 0 ? (
        <p className="px-4 py-6 text-center text-subtle text-[10px]">
          Add tickers to track live prices and set alerts.
        </p>
      ) : (
        <div className="max-h-56 overflow-y-auto">
          {items.map(item => (
            <div key={item.ticker} className="px-4 py-2.5 border-b border-hover last:border-0 flex items-center gap-2.5 group">
              <StockLogo ticker={item.ticker} size={20} />
              <span className="text-bright text-[11px] font-bold font-mono">{item.ticker}</span>
              <div className="ml-auto text-right">
                <span className="text-body text-[11px] font-mono tabular-nums">
                  {item.price != null ? `$${item.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                </span>
                {item.day_change_pct != null && (
                  <span className={`ml-2 text-[10px] font-semibold tabular-nums ${item.day_change_pct >= 0 ? 'text-gain' : 'text-loss'}`}>
                    {item.day_change_pct >= 0 ? '+' : ''}{item.day_change_pct.toFixed(2)}%
                  </span>
                )}
              </div>
              <button
                onClick={() => remove(item.ticker)}
                aria-label={`Remove ${item.ticker}`}
                className="text-subtle hover:text-loss text-[11px] opacity-0 group-hover:opacity-100 transition-opacity"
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

export default function OnboardingPrompt({ onLinked }: { onLinked: () => void }) {
  const { user } = useAuth()
  const paid = isPaid(user)
  return (
    <div className="flex flex-col items-center justify-start h-full p-8 gap-6 overflow-y-auto">
      {/* Header */}
      <div className="text-center">
        <div className="flex items-center gap-2.5 justify-center mb-3">
          <ZenithLogo size={24} />
          <span className="text-bright font-semibold text-base tracking-wide">ZENITH</span>
        </div>
        <h1 className="text-bright text-xl font-bold mb-1.5">Welcome to your command center</h1>
        <p className="text-subtle text-[11px] max-w-sm leading-relaxed">
          Track the market with your free watchlist below, or connect a broker
          to unlock your full portfolio with AI analysis.
        </p>
      </div>

      {/* Free-tier watchlist */}
      <WatchlistPanel />

      {/* Upgrade path */}
      <div className="w-full max-w-md bg-card border border-accent-teal/25 rounded-2xl p-5 text-center">
        <p className="text-bright text-[12px] font-bold mb-1">Ready for the full command center?</p>
        <p className="text-subtle text-[10px] leading-relaxed mb-4">
          Link your real brokerage accounts to get live P&L, morning briefings,
          and an AI analyst on every position. Zenith never sees your login —
          authentication happens through Plaid's secure widget.
        </p>
        <div className="flex flex-col items-center gap-2">
          {paid ? (
            <>
              <ConnectBrokerButton onSuccess={onLinked} />
              <p className="text-subtle text-[8px]">
                Supports Fidelity, Schwab, Robinhood, and 12,000+ institutions
              </p>
            </>
          ) : (
            <>
              <a
                href={`${LANDING_URL}/pricing`}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-accent-teal text-page text-[11px] font-bold px-6 py-2.5 rounded-xl hover:opacity-90 transition-opacity"
              >
                Upgrade to Operator
              </a>
              <p className="text-subtle text-[8px]">
                7-day free trial · Fidelity, Schwab, Robinhood, and 12,000+ institutions
              </p>
            </>
          )}
        </div>
      </div>

      {/* Feature list */}
      <div className="grid grid-cols-2 gap-3 w-full max-w-md pb-4">
        {FEATURES.map(f => (
          <div key={f.label} className="bg-card border border-border-base rounded-xl px-4 py-3 flex gap-3 items-start">
            <span className="text-base mt-0.5">{f.icon}</span>
            <div>
              <div className="text-body text-[11px] font-semibold">{f.label}</div>
              <div className="text-subtle text-[9px] mt-0.5 leading-relaxed">{f.sub}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
