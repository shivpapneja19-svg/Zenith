'use client'

import { useEffect, useState } from 'react'
import ZenithLogo from '@/components/ZenithLogo'
import { fetchRegime } from '@/app/lib/api'

type MarketRegime = {
  trend: string
  volatility: string
  sentiment: string
  active_strategies: string[]
  suppressed_strategies: string[]
  detected_at: string
}

const TREND_LABEL: Record<string, string> = {
  'trending':       'TRENDING',
  'mean-reverting': 'MEAN-REV',
  'choppy':         'CHOPPY',
}

const VOL_COLOR: Record<string, string> = {
  'low':      'text-gain',
  'moderate': 'text-amber-400',
  'high':     'text-loss',
}

const SENTIMENT_COLOR: Record<string, string> = {
  'risk-on':  'text-gain',
  'risk-off': 'text-loss',
  'neutral':  'text-muted',
}

export default function TopBar() {
  const [regime, setRegime] = useState<MarketRegime | null>(null)
  const [time, setTime] = useState('')

  useEffect(() => {
    fetchRegime().then(setRegime).catch(console.error)
    const tick = () => {
      const now = new Date()
      const etHour = (now.getUTCHours() - 4 + 24) % 24
      setTime(`${String(etHour).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')} ET`)
    }
    tick()
    const interval = setInterval(tick, 60_000)
    return () => clearInterval(interval)
  }, [])

  return (
    <header className="bg-page border-b border-border-base flex items-center gap-3 px-4 py-2.5 flex-shrink-0">
      <div className="flex items-center gap-2.5">
        <ZenithLogo size={28} />
        <div className="font-mono text-[13px] font-extrabold tracking-[3px]">
          <span className="text-accent-teal">ZEN</span>
          <span className="text-accent-blue">ITH</span>
        </div>
      </div>
      <span className="text-subtle text-[10px]">Portfolio Command Center</span>

      {regime && (
        <div className="ml-4 flex items-center gap-1.5 bg-card border border-border-base rounded-lg px-3 py-1.5">
          <span className="text-subtle text-[8px] uppercase tracking-[1px] mr-1">Regime</span>
          <span className="text-bright text-[9px] font-bold tracking-wide">
            {TREND_LABEL[regime.trend] ?? regime.trend.toUpperCase()}
          </span>
          <span className="text-border-base text-[8px]">·</span>
          <span className={`text-[9px] font-semibold ${VOL_COLOR[regime.volatility] ?? 'text-muted'}`}>
            {regime.volatility.toUpperCase()} VOL
          </span>
          <span className="text-border-base text-[8px]">·</span>
          <span className={`text-[9px] font-semibold ${SENTIMENT_COLOR[regime.sentiment] ?? 'text-muted'}`}>
            {regime.sentiment.toUpperCase()}
          </span>
          <span className="text-subtle text-[8px] ml-1">since {regime.detected_at}</span>
        </div>
      )}

      <div className="ml-auto flex items-center gap-2">
        <div className="flex items-center gap-1.5 bg-gain/10 border border-gain/25 rounded-full px-2.5 py-0.5">
          <span className="w-1.5 h-1.5 rounded-full bg-gain animate-pulse" />
          <span className="text-gain text-[9px] font-semibold tracking-widest">LIVE</span>
        </div>
        <span className="text-muted text-[9px]">NYSE OPEN · {time}</span>
      </div>
    </header>
  )
}
