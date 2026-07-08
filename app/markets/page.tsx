'use client'

import { useEffect, useState } from 'react'
import { fetchCrossAssets, fetchSectorMomentum, fetchRegime, fetchExecutionWindow } from '@/app/lib/api'
import ChartPanel, { type AssetInfo } from '@/components/ChartPanel'
import WatchlistCard from '@/components/WatchlistCard'
import StockLogo from '@/components/StockLogo'

// ── Types ─────────────────────────────────────────────────────────────────────

type CrossAsset = {
  ticker: string
  label: string
  category: string
  price: number
  day_change_pct: number
  week_change_pct: number
  signal: 'risk-on' | 'risk-off' | 'neutral'
}

type SectorMomentum = {
  sector: string
  etf: string
  momentum_5d: number
  momentum_20d: number
  signal: 'strong' | 'positive' | 'neutral' | 'negative' | 'weak'
  color: string
}

type Regime = {
  trend: string
  volatility: string
  sentiment: string
  active_strategies: string[]
  suppressed_strategies: string[]
  detected_at: string
}

type ExecWindow = {
  recommended: string
  liquidity_score: number
  projected_slippage: string
  venue_advice: string
}

// ── Style maps ────────────────────────────────────────────────────────────────

const CAT_ICON: Record<string, string> = {
  equity:     '📈',
  bond:       '🏛',
  commodity:  '🥇',
  crypto:     '₿',
  fx:         '💱',
  volatility: '⚡',
}

const SIGNAL_STYLES: Record<string, { text: string; badge: string }> = {
  'risk-on':  { text: 'text-gain', badge: 'bg-gain/10 border-gain/30 text-gain'   },
  'risk-off': { text: 'text-loss', badge: 'bg-loss/10 border-loss/30 text-loss'   },
  'neutral':  { text: 'text-muted', badge: 'bg-hover border-border-base text-muted' },
}

const MOMENTUM_BG: Record<string, string> = {
  strong:   'bg-gain/20',
  positive: 'bg-gain/8',
  neutral:  'bg-hover',
  negative: 'bg-loss/8',
  weak:     'bg-loss/20',
}

const MOMENTUM_TEXT: Record<string, string> = {
  strong:   'text-gain',
  positive: 'text-gain',
  neutral:  'text-muted',
  negative: 'text-loss',
  weak:     'text-loss',
}

const VOL_COLOR: Record<string, string> = {
  low:      'text-gain',
  moderate: 'text-amber-400',
  high:     'text-loss',
}

// Static economic calendar — upcoming macro events
const ECON_CALENDAR = [
  { date: 'Jun 18', event: 'FOMC Meeting Minutes',    impact: 'high',   expectation: 'Hold at 5.25–5.50%'       },
  { date: 'Jun 20', event: 'Initial Jobless Claims',  impact: 'medium', expectation: '225K est (prev 222K)'     },
  { date: 'Jun 25', event: 'Consumer Confidence',     impact: 'medium', expectation: '100.5 est (prev 98.0)'    },
  { date: 'Jul 2',  event: 'Non-Farm Payrolls',       impact: 'high',   expectation: '+190K est (prev +272K)'   },
  { date: 'Jul 10', event: 'CPI (Jun)',                impact: 'high',   expectation: '+0.1% MoM est'            },
]

const IMPACT_DOT: Record<string, string> = {
  high:   'bg-amber-400',
  medium: 'bg-accent-blue',
  low:    'bg-subtle',
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function MarketsPage() {
  const [assets,   setAssets]   = useState<CrossAsset[]>([])
  const [sectors,  setSectors]  = useState<SectorMomentum[]>([])
  const [regime,   setRegime]   = useState<Regime | null>(null)
  const [exec,     setExec]     = useState<ExecWindow | null>(null)
  const [loading,  setLoading]  = useState(true)
  const [selected, setSelected] = useState<AssetInfo | null>(null)

  useEffect(() => {
    Promise.all([
      fetchCrossAssets().then(setAssets),
      fetchSectorMomentum().then(setSectors),
      fetchRegime().then(setRegime),
      fetchExecutionWindow().then(setExec),
    ])
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  // Derived: how many assets are risk-on vs risk-off
  const riskOnCount  = assets.filter((a) => a.signal === 'risk-on').length
  const riskOffCount = assets.filter((a) => a.signal === 'risk-off').length
  const marketBias   = riskOnCount > riskOffCount ? 'risk-on' : riskOffCount > riskOnCount ? 'risk-off' : 'mixed'
  const biasStyle    = SIGNAL_STYLES[marketBias === 'mixed' ? 'neutral' : marketBias]

  // VIX level from cross assets
  const vix = assets.find((a) => a.ticker === '^VIX')
  const vixLevel = vix ? vix.price : null
  const vixLabel = vixLevel == null ? '—' : vixLevel < 15 ? 'Calm' : vixLevel < 20 ? 'Elevated' : vixLevel < 30 ? 'Stressed' : 'Fear'
  const vixColor = vixLevel == null ? 'text-muted' : vixLevel < 15 ? 'text-gain' : vixLevel < 20 ? 'text-amber-400' : 'text-loss'

  return (
    <div className="p-[18px] flex flex-col gap-3.5 h-full overflow-y-auto">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-bright text-[13px] font-bold tracking-wide">Market Pulse</h1>
          <p className="text-muted text-[10px] font-sans mt-0.5">Cross-asset flows · sector rotation · macro calendar</p>
        </div>
        <div className="flex items-center gap-3">
          {regime && (
            <span className={`text-[8px] font-bold uppercase tracking-wide ${VOL_COLOR[regime.volatility]}`}>
              {regime.volatility} vol
            </span>
          )}
          {!loading && (
            <div className={`flex items-center gap-1.5 border rounded-lg px-2.5 py-1 ${biasStyle.badge}`}>
              <span className={`text-[8px] font-bold uppercase tracking-wide`}>
                {riskOnCount}↑ risk-on · {riskOffCount}↓ risk-off
              </span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-gain animate-pulse" />
            <span className="text-gain text-[9px] font-semibold tracking-widest">LIVE</span>
          </div>
        </div>
      </div>

      {/* ── Your Stocks (watchlist) ── */}
      <WatchlistCard
        onSelect={(q) =>
          setSelected({
            ticker: q.ticker,
            label: q.ticker,
            category: 'equity',
            price: q.price ?? 0,
            day_change_pct: q.day_change_pct ?? 0,
            week_change_pct: 0,
            signal: (q.day_change_pct ?? 0) >= 0 ? 'risk-on' : 'risk-off',
          })
        }
      />

      {/* ── Cross-Asset Flow Grid ── */}
      <div>
        <span className="text-subtle text-[8px] font-semibold uppercase tracking-[1.5px] mb-2 block">
          Cross-Asset Flow
        </span>
        <div className="grid grid-cols-4 gap-2">
          {loading
            ? Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="bg-card border border-border-base rounded-xl h-[86px] animate-pulse" />
              ))
            : assets.map((asset) => {
                const st = SIGNAL_STYLES[asset.signal]
                const isVix = asset.category === 'volatility'
                const dayDir = isVix
                  ? (asset.day_change_pct > 0 ? 'risk-off' : 'risk-on')
                  : asset.signal
                const dayColor = dayDir === 'risk-on' ? 'text-gain' : dayDir === 'risk-off' ? 'text-loss' : 'text-muted'
                return (
                  <div key={asset.ticker}
                    onClick={() => setSelected(asset)}
                    className="bg-card border border-border-base rounded-xl px-3.5 py-3 flex flex-col gap-1.5 hover:bg-hover hover:border-border-hover transition-colors cursor-pointer group">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <StockLogo ticker={asset.ticker} size={18} />
                        <span className="text-muted text-[8px] font-mono">{asset.ticker === 'DX-Y.NYB' ? 'DXY' : asset.ticker}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-subtle text-[7px] opacity-0 group-hover:opacity-100 transition-opacity">chart →</span>
                        <span className={`text-[6px] font-bold uppercase border rounded px-1 py-0.5 ${st.badge}`}>
                          {asset.signal === 'risk-on' ? '↑' : asset.signal === 'risk-off' ? '↓' : '–'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-end justify-between">
                      <div>
                        <div className="text-subtle text-[8px] font-sans">{asset.label}</div>
                        <div className="font-mono text-[14px] font-bold text-bright leading-tight">
                          {asset.price > 1000
                            ? asset.price.toLocaleString('en-US', { maximumFractionDigits: 0 })
                            : asset.price.toFixed(asset.price < 10 ? 2 : 2)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className={`font-mono text-[11px] font-bold ${dayColor}`}>
                          {asset.day_change_pct >= 0 ? '+' : ''}{asset.day_change_pct.toFixed(2)}%
                        </div>
                        <div className="text-subtle text-[8px] font-mono">
                          {asset.week_change_pct >= 0 ? '+' : ''}{asset.week_change_pct.toFixed(2)}% 5d
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
        </div>
      </div>

      {/* ── Sector Rotation + VIX Context side by side ── */}
      <div className="grid grid-cols-[1fr_280px] gap-3 flex-1 min-h-0">

        {/* Sector Rotation Heatmap */}
        <div className="bg-card border border-border-base rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 border-b border-border-base flex items-center justify-between flex-shrink-0">
            <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Sector Rotation</span>
            <span className="text-subtle text-[8px]">5d · 20d momentum via ETF proxy</span>
          </div>
          <div className="overflow-y-auto flex-1 p-3 flex flex-col gap-1.5">
            {loading
              ? Array.from({ length: 11 }).map((_, i) => (
                  <div key={i} className="h-8 bg-hover rounded-lg animate-pulse" />
                ))
              : sectors.map((s) => {
                  const maxAbs = 6
                  const clamp = (v: number) => Math.max(-maxAbs, Math.min(maxAbs, v))
                  const bar5d  = (clamp(s.momentum_5d)  / maxAbs) * 50   // % of half-bar
                  const bar20d = (clamp(s.momentum_20d) / maxAbs) * 50
                  return (
                    <div key={s.sector} className={`rounded-lg px-3 py-2 flex items-center gap-3 ${MOMENTUM_BG[s.signal]}`}>
                      {/* Sector name + ETF */}
                      <div className="w-28 flex-shrink-0">
                        <div className="text-label text-[10px] font-bold">{s.sector}</div>
                        <div className="text-subtle text-[8px] font-mono">{s.etf}</div>
                      </div>

                      {/* Dual momentum bar */}
                      <div className="flex-1 flex flex-col gap-1">
                        {/* 5d bar */}
                        <div className="flex items-center gap-1.5">
                          <span className="text-subtle text-[7px] w-5">5d</span>
                          <div className="flex-1 flex h-1.5 rounded-full overflow-hidden bg-hover">
                            {/* negative side */}
                            <div className="w-1/2 flex justify-end">
                              {s.momentum_5d < 0 && (
                                <div className="h-full rounded-l bg-loss" style={{ width: `${Math.abs(bar5d)}%` }} />
                              )}
                            </div>
                            {/* positive side */}
                            <div className="w-1/2">
                              {s.momentum_5d >= 0 && (
                                <div className="h-full rounded-r bg-gain" style={{ width: `${bar5d}%` }} />
                              )}
                            </div>
                          </div>
                        </div>
                        {/* 20d bar */}
                        <div className="flex items-center gap-1.5">
                          <span className="text-subtle text-[7px] w-5">20d</span>
                          <div className="flex-1 flex h-1 rounded-full overflow-hidden bg-hover opacity-60">
                            <div className="w-1/2 flex justify-end">
                              {s.momentum_20d < 0 && (
                                <div className="h-full rounded-l bg-loss" style={{ width: `${Math.abs(bar20d)}%` }} />
                              )}
                            </div>
                            <div className="w-1/2">
                              {s.momentum_20d >= 0 && (
                                <div className="h-full rounded-r bg-gain" style={{ width: `${bar20d}%` }} />
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Values */}
                      <div className="text-right flex-shrink-0 w-16">
                        <div className={`font-mono text-[11px] font-bold ${MOMENTUM_TEXT[s.signal]}`}>
                          {s.momentum_5d >= 0 ? '+' : ''}{s.momentum_5d.toFixed(2)}%
                        </div>
                        <div className="text-subtle text-[8px] font-mono">
                          {s.momentum_20d >= 0 ? '+' : ''}{s.momentum_20d.toFixed(1)}% 20d
                        </div>
                      </div>

                      {/* Signal badge */}
                      <div className="w-14 flex-shrink-0 text-center">
                        <span className={`text-[7px] font-bold uppercase tracking-wide ${MOMENTUM_TEXT[s.signal]}`}>
                          {s.signal}
                        </span>
                      </div>
                    </div>
                  )
                })}
          </div>
        </div>

        {/* Right column: VIX + Execution + Econ Calendar */}
        <div className="flex flex-col gap-3 min-h-0">

          {/* VIX Context */}
          <div className="bg-card border border-border-base rounded-xl p-4 flex-shrink-0">
            <div className="flex items-center justify-between mb-3">
              <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Volatility</span>
              <span className={`text-[9px] font-bold uppercase ${vixColor}`}>{vixLabel}</span>
            </div>
            <div className={`font-mono text-[32px] font-bold leading-none mb-1 ${vixColor}`}>
              {vixLevel != null ? vixLevel.toFixed(2) : '—'}
            </div>
            <div className="text-muted text-[9px] font-sans">VIX · CBOE Fear Index</div>
            {vix && (
              <div className={`mt-2 text-[8px] font-mono ${vix.day_change_pct > 0 ? 'text-loss' : 'text-gain'}`}>
                {vix.day_change_pct >= 0 ? '+' : ''}{vix.day_change_pct.toFixed(2)}% today
              </div>
            )}
            <div className="mt-3 flex flex-col gap-1">
              {[
                { label: '< 15',  desc: 'Calm — low volatility regime'          },
                { label: '15–20', desc: 'Elevated — moderate caution'           },
                { label: '20–30', desc: 'Stressed — hedges recommended'         },
                { label: '> 30',  desc: 'Fear — de-risk, manage drawdown'       },
              ].map((row) => (
                <div key={row.label} className="flex items-center gap-2">
                  <span className="font-mono text-[7px] text-subtle w-10 flex-shrink-0">{row.label}</span>
                  <span className="text-subtle text-[8px] font-sans">{row.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Best Execution Window */}
          {exec && (
            <div className="bg-card border border-border-base rounded-xl p-4 flex-shrink-0">
              <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Best Execution</span>
              <div className="font-mono text-[18px] font-bold text-bright mt-2 mb-1">{exec.recommended}</div>
              <div className="flex items-center gap-3 mb-2">
                <div>
                  <span className="text-subtle text-[7px]">LIQUIDITY</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <div className="w-16 h-1 bg-hover rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-accent-blue" style={{ width: `${exec.liquidity_score}%` }} />
                    </div>
                    <span className="font-mono text-[9px] text-bright">{exec.liquidity_score}</span>
                  </div>
                </div>
                <div>
                  <span className="text-subtle text-[7px]">SLIPPAGE</span>
                  <div className="font-mono text-[11px] text-gain mt-0.5">{exec.projected_slippage}</div>
                </div>
              </div>
              <p className="text-subtle text-[8px] font-sans leading-[1.5]">{exec.venue_advice}</p>
            </div>
          )}

          {/* Economic Calendar */}
          <div className="bg-card border border-border-base rounded-xl overflow-hidden flex flex-col flex-1 min-h-0">
            <div className="px-4 py-2.5 border-b border-border-base flex-shrink-0">
              <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Economic Calendar</span>
            </div>
            <div className="overflow-y-auto flex-1">
              {ECON_CALENDAR.map((ev) => (
                <div key={ev.event} className="px-3 py-3 border-b border-hover last:border-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${IMPACT_DOT[ev.impact]}`} />
                    <span className="font-mono text-[8px] text-muted">{ev.date}</span>
                  </div>
                  <div className="text-label text-[10px] font-bold leading-tight">{ev.event}</div>
                  <div className="text-subtle text-[8px] font-sans mt-0.5">{ev.expectation}</div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* Chart slide-over */}
      <ChartPanel asset={selected} onClose={() => setSelected(null)} />
    </div>
  )
}
