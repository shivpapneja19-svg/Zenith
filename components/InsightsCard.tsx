'use client'

import { useEffect, useState } from 'react'
import StockLogo from './StockLogo'
import { fetchInsights, type Insight } from '@/app/lib/api'

const SEVERITY = {
  positive: { dot: 'bg-gain',      border: 'border-gain/20' },
  warning:  { dot: 'bg-amber-400', border: 'border-amber-400/20' },
  info:     { dot: 'bg-accent-blue', border: 'border-accent-blue/20' },
} as const

/**
 * Proactive portfolio intelligence: concentration risk, dollar-impact
 * movers, diversification, and cost-basis wins/losses. Computed live
 * from holdings — the app tells you things before you ask.
 */
export default function InsightsCard() {
  const [insights, setInsights] = useState<Insight[]>([])

  useEffect(() => {
    fetchInsights().then(setInsights).catch(() => {})
  }, [])

  if (insights.length === 0) return null

  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(insights.length, 4)}, 1fr)` }}>
      {insights.map(ins => {
        const s = SEVERITY[ins.severity] ?? SEVERITY.info
        return (
          <div
            key={ins.title}
            className={`glass-depth border ${s.border} rounded-xl px-4 py-3 flex gap-2.5 items-start`}
          >
            <span className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${s.dot}`} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {ins.ticker && <StockLogo ticker={ins.ticker} size={14} />}
                <span className="text-bright text-[10px] font-semibold leading-tight">{ins.title}</span>
              </div>
              <p className="text-subtle text-[9px] mt-1 leading-relaxed line-clamp-2">{ins.detail}</p>
            </div>
          </div>
        )
      })}
    </div>
  )
}
