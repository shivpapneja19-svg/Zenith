'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { fetchAlertFeed, primeDesktopNotifications, notifyDesktop, requestNotifyPermission } from '@/app/lib/alerts-api'
import AlertsPanel from '@/components/AlertsPanel'
import { useAuth } from '@/app/lib/AuthContext'
import { getMarketStatus, type MarketStatus } from '@/app/lib/marketClock'

const SESSION_DOT: Record<MarketStatus['session'], string> = {
  open: 'bg-gain animate-pulse',
  pre: 'bg-[#f59e0b]',
  post: 'bg-[#f59e0b]',
  closed: 'bg-subtle',
}

export default function TopBar({ onCommand }: { onCommand?: () => void }) {
  const { user } = useAuth()
  const [status, setStatus] = useState<MarketStatus | null>(null)
  const [unread, setUnread] = useState(0)
  const [alertsOpen, setAlertsOpen] = useState(false)

  useEffect(() => {
    // First fetch primes the "already seen" set so old alerts never
    // desktop-notify on page load; later polls notify only genuinely new ones.
    let first = true
    const poll = () =>
      fetchAlertFeed()
        .then((feed) => {
          if (first) { primeDesktopNotifications(feed); first = false }
          else notifyDesktop(feed)
          setUnread(feed.filter((a) => !a.read).length)
        })
        .catch(() => {})
    poll()
    const unreadInterval = setInterval(poll, 15_000)

    const tick = () => setStatus(getMarketStatus())
    tick()
    const interval = setInterval(tick, 30_000)
    return () => { clearInterval(interval); clearInterval(unreadInterval) }
  }, [])

  return (
    <header className="bg-page/80 backdrop-blur-sm border-b border-border-base flex items-center gap-3 px-5 py-2.5 flex-shrink-0">
      {/* Search — click or ⌘K */}
      <button
        onClick={onCommand}
        className="flex items-center gap-2.5 bg-card border border-border-base rounded-xl pl-3 pr-2.5 py-2 hover:border-border-hover transition-colors group w-full max-w-xs"
        title="Search — ⌘K"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted group-hover:text-body transition-colors">
          <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
        </svg>
        <span className="text-muted text-[11px] group-hover:text-body transition-colors">Search stocks or jump to…</span>
        <kbd className="ml-auto text-subtle text-[9px] font-mono border border-border-base rounded px-1.5 py-0.5">⌘K</kbd>
      </button>

      <div className="ml-auto flex items-center gap-2.5">
        {/* Live market status — real NYSE sessions, DST-correct */}
        {status && (
          <span className="hidden sm:flex items-center gap-1.5 text-muted text-[10px] whitespace-nowrap" title={`${status.label} · ${status.detail}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${SESSION_DOT[status.session]}`} />
            <span className={status.session === 'open' ? 'text-body' : ''}>{status.label}</span>
            <span className="text-subtle hidden md:inline">· {status.detail}</span>
            <span className="text-subtle font-mono">· {status.etTime}</span>
          </span>
        )}

        {/* Notifications */}
        <button
          onClick={() => {
            requestNotifyPermission() // user gesture — safe moment to ask
            setAlertsOpen((v) => !v)
          }}
          className={`relative p-2 rounded-xl transition-colors ${alertsOpen ? 'bg-hover text-body' : 'hover:bg-hover'}`}
          title="Notifications"
          aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
            className={`transition-colors ${alertsOpen ? 'text-body' : 'text-muted hover:text-body'}`}>
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
          </svg>
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 bg-loss text-white text-[8px] font-bold rounded-full min-w-[16px] h-[16px] flex items-center justify-center px-1 leading-none ring-2 ring-page">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>

        {/* Account */}
        {user && (
          <Link
            href="/settings"
            title="Account & settings"
            className="flex items-center gap-2 bg-card border border-border-base rounded-full pl-1 pr-3 py-1 hover:border-border-hover hover:bg-hover transition-colors"
          >
            <span className="w-6 h-6 rounded-full bg-accent-teal/15 border border-accent-teal/40 flex items-center justify-center text-accent-teal text-[10px] font-bold">
              {(user.full_name || user.email)[0]?.toUpperCase()}
            </span>
            <span className="text-body text-[11px] font-medium">
              {user.full_name?.split(' ')[0] || 'Account'}
            </span>
          </Link>
        )}
      </div>

      <AlertsPanel
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        onRead={() => fetchAlertFeed().then((f) => setUnread(f.filter((a) => !a.read).length)).catch(() => {})}
      />
    </header>
  )
}
