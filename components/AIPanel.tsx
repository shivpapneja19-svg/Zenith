'use client'

import { useState } from 'react'
import { AI_MESSAGES, AI_SUGGESTIONS, MARKET_REGIME } from '@/data/mock'

type Props = {
  open: boolean
  onClose: () => void
}

type Mode = 'chat' | 'xse' | 'execution'

const MODES: { id: Mode; label: string; tooltip: string }[] = [
  { id: 'chat',      label: 'Analyst',   tooltip: 'Portfolio AI chat'          },
  { id: 'xse',       label: 'Signals',   tooltip: 'Explainable Signal Engine'  },
  { id: 'execution', label: 'Execute',   tooltip: 'Smart Execution Layer'       },
]

const REGIME_COLOR = {
  'risk-on':  'text-gain',
  'risk-off': 'text-loss',
  'neutral':  'text-muted',
}

export default function AIPanel({ open, onClose }: Props) {
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<Mode>('chat')

  return (
    <>
      <div
        className={`fixed inset-0 bg-black/50 z-40 transition-opacity duration-200
          ${open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      <aside
        className={`fixed top-0 right-0 bottom-0 w-[400px] bg-panel border-l border-border-base z-50
          flex flex-col shadow-[−20px_0_60px_rgba(0,0,0,0.6)]
          transition-transform duration-[250ms] ease-slide
          ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-border-base flex items-center gap-2.5 flex-shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#1a3a6b] to-[#172033] border border-[#1e3a5f] flex items-center justify-center text-accent-blue text-xs">
            ⬡
          </div>
          <div>
            <div className="text-bright text-[11px] font-bold tracking-[0.5px]">Zenith AI Analyst</div>
            <div className={`text-[9px] font-sans ${REGIME_COLOR[MARKET_REGIME.sentiment]}`}>
              {MARKET_REGIME.trend.toUpperCase()} · {MARKET_REGIME.volatility.toUpperCase()} VOL · {MARKET_REGIME.sentiment.toUpperCase()}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close AI panel"
            className="ml-auto w-6 h-6 rounded-md flex items-center justify-center text-muted hover:bg-hover hover:text-label transition-colors text-sm"
          >
            ✕
          </button>
        </div>

        {/* Mode switcher */}
        <div className="flex border-b border-border-base flex-shrink-0">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              title={m.tooltip}
              className={`flex-1 py-2 text-[9px] font-semibold uppercase tracking-[1px] transition-colors
                ${mode === m.id
                  ? 'text-accent-blue border-b-2 border-accent-blue bg-hover'
                  : 'text-muted hover:text-label'
                }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Chat mode */}
        {mode === 'chat' && (
          <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-2.5">
            {AI_MESSAGES.map((msg, i) => (
              msg.role === 'user' ? (
                <div key={i} className="flex justify-end">
                  <div className="bg-[#172033] border border-[#1e3a5f] rounded-[10px_10px_3px_10px] px-3 py-2 max-w-[80%] text-body text-[11px] leading-[1.5] font-sans">
                    {msg.content}
                  </div>
                </div>
              ) : (
                <div key={i} className="flex gap-2 items-start">
                  <div className="w-[22px] h-[22px] rounded-md bg-gradient-to-br from-[#1a3a6b] to-[#172033] border border-[#1e3a5f] flex items-center justify-center text-accent-blue text-[9px] flex-shrink-0 mt-0.5">
                    ⬡
                  </div>
                  <div className="bg-card border border-border-base rounded-[3px_10px_10px_10px] px-3 py-2.5 text-body text-[11px] leading-[1.6] font-sans whitespace-pre-wrap flex-1">
                    {msg.content}
                  </div>
                </div>
              )
            ))}
          </div>
        )}

        {/* XSE mode — 01 */}
        {mode === 'xse' && (
          <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
            <div className="bg-card border border-border-base rounded-xl p-3.5">
              <div className="text-label text-[10px] font-semibold uppercase tracking-[1px] mb-2">Signal Explain Mode</div>
              <p className="text-body text-[10px] leading-[1.5] font-sans">
                Click any position row in the table to expand its full signal narrative — factors that fired, historical reliability, and confidence interval.
              </p>
            </div>
            <div className="bg-card border border-border-base rounded-xl p-3.5">
              <div className="text-label text-[10px] font-semibold uppercase tracking-[1px] mb-2">Portfolio Signal Summary</div>
              <div className="flex flex-col gap-1.5">
                {[
                  { label: 'Strong Buy', tickers: ['META', 'MSFT'], color: 'text-gain' },
                  { label: 'Buy',        tickers: ['AMZN'],         color: 'text-gain' },
                  { label: 'Hold',       tickers: ['NVDA', 'GOOGL'], color: 'text-amber-400' },
                  { label: 'Watch',      tickers: ['AAPL'],         color: 'text-muted' },
                  { label: 'Sell',       tickers: ['TSLA'],         color: 'text-loss' },
                ].map((group) => (
                  <div key={group.label} className="flex items-center gap-2">
                    <span className={`text-[9px] font-bold w-20 ${group.color}`}>{group.label}</span>
                    <div className="flex gap-1">
                      {group.tickers.map((t) => (
                        <span key={t} className="font-mono text-[9px] bg-hover rounded px-1.5 py-0.5 text-bright">{t}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-card border border-border-base rounded-xl p-3.5">
              <div className="text-label text-[10px] font-semibold uppercase tracking-[1px] mb-2">Anti-Convergence Alert — 05</div>
              <p className="text-body text-[10px] leading-[1.5] font-sans">
                <span className="text-orange-400 font-semibold">NVDA</span> and <span className="text-orange-400 font-semibold">TSLA</span> signals are crowded across retail platforms. 3,200+ users hold similar setups. Consider reducing before the herd exits.
              </p>
              <div className="mt-2 flex gap-2">
                <span className="text-subtle text-[8px] bg-orange-400/10 border border-orange-400/25 rounded px-1.5 py-0.5 text-orange-400">NVDA · 78/100 saturation</span>
                <span className="text-subtle text-[8px] bg-orange-400/10 border border-orange-400/25 rounded px-1.5 py-0.5 text-orange-400">TSLA · 61/100 saturation</span>
              </div>
            </div>
          </div>
        )}

        {/* Execution mode — 04 */}
        {mode === 'execution' && (
          <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
            <div className="bg-card border border-border-base rounded-xl p-3.5">
              <div className="text-label text-[10px] font-semibold uppercase tracking-[1px] mb-1">Optimal Window Today</div>
              <div className="font-mono text-[20px] font-bold text-bright">14:45 – 15:15 ET</div>
              <p className="text-subtle text-[9px] font-sans mt-0.5">High liquidity window — institutional rebalancing period</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Liquidity Score', value: '82 / 100', color: 'text-gain' },
                { label: 'Est. Slippage',   value: '~0.04%',   color: 'text-gain' },
                { label: 'Spread (NVDA)',   value: '$0.02',     color: 'text-bright' },
                { label: 'Volume Rank',     value: 'Top 15%',   color: 'text-bright' },
              ].map((stat) => (
                <div key={stat.label} className="bg-card border border-border-base rounded-xl px-3 py-2.5">
                  <div className="text-subtle text-[8px] uppercase tracking-[1px]">{stat.label}</div>
                  <div className={`font-mono text-[14px] font-bold mt-0.5 ${stat.color}`}>{stat.value}</div>
                </div>
              ))}
            </div>
            <div className="bg-card border border-border-base rounded-xl p-3.5">
              <div className="text-label text-[10px] font-semibold uppercase tracking-[1px] mb-1.5">Venue Recommendation</div>
              <p className="text-body text-[10px] leading-[1.5] font-sans">
                Route via <span className="text-bright font-semibold">Fidelity</span> — tighter spreads on NVDA vs Robinhood at this hour. Avoid market orders on TSLA until after 15:00 ET due to thin book depth.
              </p>
            </div>
            <div className="bg-card border border-border-base rounded-xl p-3.5">
              <div className="text-label text-[10px] font-semibold uppercase tracking-[1px] mb-1.5">Regime-Adjusted Strategy</div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="text-gain text-[9px]">✓ Active</span>
                  <span className="text-label text-[9px]">Momentum · Breakout · Earnings Drift</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-loss text-[9px]">✕ Suppressed</span>
                  <span className="text-muted text-[9px]">Mean Reversion · Pairs Trading</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Suggestion chips — only in chat mode */}
        {mode === 'chat' && (
          <div className="px-3.5 pb-2.5 flex flex-col gap-1.5 flex-shrink-0">
            <span className="text-subtle text-[8px] uppercase tracking-[1px] font-sans">Try asking</span>
            {AI_SUGGESTIONS.map((s) => (
              <button
                key={s.label}
                onClick={() => setInput(s.label)}
                className="bg-card border border-border-base rounded-md px-2.5 py-1.5 text-dim text-[10px] font-sans text-left hover:border-border-hover hover:text-label transition-colors"
              >
                {s.label}
              </button>
            ))}
          </div>
        )}

        {/* Input bar */}
        <div className="px-3.5 py-3 border-t border-border-base flex gap-2 items-center flex-shrink-0">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={mode === 'xse' ? 'Explain signal for...' : mode === 'execution' ? 'Ask about execution...' : 'Ask about your portfolio...'}
            aria-label="Ask AI analyst"
            className="flex-1 bg-card border border-border-base rounded-lg px-3 py-2 text-bright text-[11px] font-sans outline-none focus:border-accent-blue placeholder:text-subtle transition-colors"
          />
          <button
            aria-label="Send message"
            className="w-8 h-8 rounded-lg bg-accent-blue hover:bg-accent-blue/80 flex items-center justify-center text-white text-xs transition-colors"
          >
            ↑
          </button>
        </div>
      </aside>
    </>
  )
}
