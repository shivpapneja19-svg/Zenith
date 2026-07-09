'use client'

import { useEffect, useState } from 'react'
import ZenithLogo from '@/components/ZenithLogo'
import { fetchRegime } from '@/app/lib/api'
import { fetchUnreadCount } from '@/app/lib/alerts-api'
import AlertsPanel from '@/components/AlertsPanel'
import Link from 'next/link'
import { useAuth } from '@/app/lib/AuthContext'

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

export default function TopBar({ onCommand }: { onCommand?: () => void }) {
  const { user } = useAuth()
  const [regime, setRegime] = useState<MarketRegime | null>(null)
  const [time, setTime] = useState('')
  const [unread, setUnread] = useState(0)
  const [alertsOpen, setAlertsOpen] = useState(false)

  useEffect(() => {
    fetchRegime().then(setRegime).catch(console.error)
    // Poll unread alert count every 60s
    const pollUnread = () => fetchUnreadCount().then(setUnread).catch(() => {})
    pollUnread()
    const unreadInterval = setInterval(pollUnread, 60_000)

    const tick = () => {
      const now = new Date()
      const etHour = (now.getUTCHours() - 4 + 24) % 24
      setTime(`${String(etHour).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')} ET`)
    }
    tick()
    const interval = setInterval(tick, 60_000)
    return () => { clearInterval(interval); clearInterval(unreadInterval) }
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

      <div className="ml-auto flex items-center gap-3">
        {/* Command palette trigger */}
        <button
          onClick={onCommand}
          className="flex items-center gap-2 bg-card border border-border-base rounded-lg pl-2.5 pr-2 py-1.5 hover:border-border-hover transition-colors group"
          title="Command palette"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted group-hover:text-body transition-colors">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
          <span className="text-muted text-[10px] group-hover:text-body transition-colors hidden sm:inline">Search</span>
          <kbd className="text-subtle text-[9px] font-mono border border-border-base rounded px-1 py-0.5 hidden sm:inline">⌘K</kbd>
        </button>

        {/* Bell icon */}
        <button
          onClick={() => setAlertsOpen(true)}
          className="relative p-1.5 rounded-lg hover:bg-hover transition-colors"
          title="Alerts"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            className="text-subtle hover:text-body transition-colors">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
          </svg>
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 bg-loss text-white text-[8px] font-bold rounded-full min-w-[14px] h-[14px] flex items-center justify-center px-0.5 leading-none">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 bg-gain/10 border border-gain/25 rounded-full px-2.5 py-0.5">
          <span className="w-1.5 h-1.5 rounded-full bg-gain animate-pulse" />
          <span className="text-gain text-[9px] font-semibold tracking-widest">LIVE</span>
        </div>
        <span className="text-muted text-[9px]">NYSE OPEN · {time}</span>

        {/* Account: avatar + first name → Settings */}
        {user && (
          <Link
            href="/settings"
            title="Account & settings"
            className="flex items-center gap-2 bg-card border border-border-base rounded-full pl-1 pr-3 py-1 hover:border-border-hover hover:bg-hover transition-colors"
          >
            <span className="w-5 h-5 rounded-full bg-accent-teal/15 border border-accent-teal/40 flex items-center justify-center text-accent-teal text-[9px] font-bold">
              {(user.full_name || user.email)[0]?.toUpperCase()}
            </span>
            <span className="text-body text-[10px] font-medium">
              {user.full_name?.split(' ')[0] || 'Account'}
            </span>
          </Link>
        )}
      </div>

      <AlertsPanel
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        onRead={() => fetchUnreadCount().then(setUnread).catch(() => {})}
      />
    </header>
  )
}
