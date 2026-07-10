'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  fetchAlertFeed, fetchRules, createRule, deleteRule, toggleRule, markAllRead,
  notifyDesktop, requestNotifyPermission,
  type TriggeredAlert, type AlertRule,
} from '@/app/lib/alerts-api'

const SEVERITY_STYLES = {
  critical: { dot: 'bg-loss', border: 'border-loss/30', bg: 'bg-loss/5' },
  warning:  { dot: 'bg-amber-400', border: 'border-amber-400/30', bg: 'bg-amber-400/5' },
  info:     { dot: 'bg-accent-blue', border: 'border-accent-blue/30', bg: 'bg-accent-blue/5' },
}

const RULE_TYPE_LABELS: Record<string, string> = {
  price_above:   '↑ Price above',
  price_below:   '↓ Price below',
  signal_change: '⚡ Signal change',
  high_news:     '📰 High-impact news',
}

type Props = { open: boolean; onClose: () => void; onRead: () => void }

export default function AlertsPanel({ open, onClose, onRead }: Props) {
  const [tab, setTab] = useState<'feed' | 'rules'>('feed')
  const [feed, setFeed] = useState<TriggeredAlert[]>([])
  const [rules, setRules] = useState<AlertRule[]>([])
  const [loading, setLoading] = useState(false)

  // New rule form
  const [ticker, setTicker] = useState('')
  const [ruleType, setRuleType] = useState('price_above')
  const [threshold, setThreshold] = useState('')
  const [creating, setCreating] = useState(false)
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>('unsupported')

  useEffect(() => {
    if (!open) return
    setLoading(true)
    Promise.all([fetchAlertFeed(), fetchRules()])
      .then(([f, r]) => { setFeed(f); setRules(r) })
      .finally(() => setLoading(false))
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPermission(Notification.permission)
    }
  }, [open])

  const handleMarkAllRead = async () => {
    await markAllRead()
    setFeed(prev => prev.map(a => ({ ...a, read: true })))
    onRead()
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ticker.trim()) return
    setCreating(true)
    try {
      const rule = await createRule(
        ticker.trim().toUpperCase(),
        ruleType,
        ['price_above', 'price_below'].includes(ruleType) ? parseFloat(threshold) : undefined,
      )
      setRules(prev => [rule, ...prev])
      setTicker(''); setThreshold('')
      // The backend evaluates the rule immediately on creation — refetch so
      // an already-true condition shows up (and desktop-notifies) right now.
      const fresh = await fetchAlertFeed()
      const hadNew = fresh.some(a => !feed.some(b => b.id === a.id))
      setFeed(fresh)
      notifyDesktop(fresh)
      onRead()
      if (hadNew) setTab('feed')
    } catch {}
    finally { setCreating(false) }
  }

  const handleDelete = async (id: number) => {
    await deleteRule(id)
    setRules(prev => prev.filter(r => r.id !== id))
  }

  const handleToggle = async (id: number) => {
    const updated = await toggleRule(id)
    setRules(prev => prev.map(r => r.id === id ? updated : r))
  }

  const unreadCount = feed.filter(a => !a.read).length

  return (
    <AnimatePresence>
      {open && (
      <motion.div key="alerts-backdrop" className="fixed inset-0 z-40" onClick={onClose}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      )}
      {open && (
      <motion.div
        key="alerts-dropdown"
        initial={{ opacity: 0, y: -10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.98 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="fixed right-3 top-[54px] w-[360px] max-h-[72vh] bg-card border border-border-hover rounded-2xl z-50 flex flex-col shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden origin-top-right"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-border-base flex items-center gap-2 flex-shrink-0">
          <span className="text-bright text-[11px] font-bold tracking-[0.5px]">Notifications</span>
          {unreadCount > 0 && (
            <span className="bg-loss/15 text-loss text-[9px] font-bold rounded-full px-1.5 py-0.5 leading-none">{unreadCount}</span>
          )}
          <div className="ml-auto flex items-center gap-2.5">
            {unreadCount > 0 && (
              <button onClick={handleMarkAllRead}
                className="text-accent-blue text-[10px] font-medium hover:underline">
                Mark all read
              </button>
            )}
            <button onClick={onClose} aria-label="Close notifications" className="text-subtle hover:text-body text-base leading-none">×</button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border-base flex-shrink-0">
          {(['feed', 'rules'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 py-2 text-[10px] font-semibold transition-colors ${
                tab === t ? 'text-bright border-b border-accent-blue' : 'text-subtle hover:text-body'
              }`}>
              {t === 'feed' ? `Feed ${feed.filter(a => !a.read).length > 0 ? `(${feed.filter(a => !a.read).length})` : ''}` : 'My Rules'}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-32">
              <span className="text-subtle text-[10px] animate-pulse">Loading…</span>
            </div>
          ) : tab === 'feed' ? (
            <>
              {notifPermission === 'default' && (
                <button
                  onClick={async () => setNotifPermission(await requestNotifyPermission())}
                  className="w-full px-4 py-2.5 border-b border-hover flex items-center gap-2 text-left hover:bg-hover/50 transition-colors"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-accent-teal animate-pulse flex-shrink-0" />
                  <span className="text-body text-[10px]">Get alerts on your desktop, even when Zenith is in the background</span>
                  <span className="ml-auto text-accent-teal text-[10px] font-semibold flex-shrink-0">Enable</span>
                </button>
              )}
              {feed.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 gap-2">
                  <span className="text-subtle text-2xl">🔔</span>
                  <span className="text-subtle text-[10px]">No alerts yet</span>
                  <span className="text-muted text-[9px]">Create rules to start getting notified</span>
                </div>
              ) : feed.map(alert => {
                const style = SEVERITY_STYLES[alert.severity] ?? SEVERITY_STYLES.info
                return (
                  <div key={alert.id}
                    className={`px-4 py-3 border-b border-hover ${alert.read ? 'opacity-60' : ''} ${style.bg}`}>
                    <div className="flex items-start gap-2">
                      <span className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${style.dot}`} />
                      <div className="flex-1 min-w-0">
                        <div className="text-body text-[10px] font-semibold leading-tight">{alert.title}</div>
                        <div className="text-subtle text-[9px] mt-0.5 leading-relaxed">{alert.message}</div>
                        <div className="text-muted text-[8px] mt-1">
                          {new Date(alert.triggered_at).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </>
          ) : (
            <>
              {/* Create rule form */}
              <form onSubmit={handleCreate} className="p-4 border-b border-border-base flex flex-col gap-2">
                <span className="text-label text-[9px] font-semibold uppercase tracking-[1px]">New Rule</span>
                <div className="flex gap-2">
                  <input value={ticker} onChange={e => setTicker(e.target.value)}
                    placeholder="Ticker (e.g. NVDA)"
                    className="flex-1 bg-panel border border-border-base rounded-lg px-2.5 py-1.5 text-body text-[11px] placeholder:text-subtle focus:outline-none focus:border-accent-blue"
                  />
                  <select value={ruleType} onChange={e => setRuleType(e.target.value)}
                    className="flex-1 bg-panel border border-border-base rounded-lg px-2 py-1.5 text-body text-[11px] focus:outline-none focus:border-accent-blue">
                    <option value="price_above">Price above</option>
                    <option value="price_below">Price below</option>
                    <option value="signal_change">Signal change</option>
                    <option value="high_news">High-impact news</option>
                  </select>
                </div>
                {['price_above', 'price_below'].includes(ruleType) && (
                  <input value={threshold} onChange={e => setThreshold(e.target.value)}
                    type="number" placeholder="Price threshold ($)"
                    className="bg-panel border border-border-base rounded-lg px-2.5 py-1.5 text-body text-[11px] placeholder:text-subtle focus:outline-none focus:border-accent-blue"
                  />
                )}
                <button type="submit" disabled={creating}
                  className="bg-accent-blue hover:bg-accent-blue/90 text-white text-[10px] font-semibold py-1.5 rounded-lg transition-colors disabled:opacity-50">
                  {creating ? 'Creating…' : 'Create Alert'}
                </button>
              </form>

              {/* Rules list */}
              {rules.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-32 gap-1">
                  <span className="text-subtle text-[10px]">No rules yet</span>
                </div>
              ) : rules.map(rule => (
                <div key={rule.id} className="px-4 py-3 border-b border-hover flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-accent-blue text-[10px] font-bold font-mono">{rule.ticker}</span>
                      <span className="text-subtle text-[9px]">{RULE_TYPE_LABELS[rule.rule_type]}</span>
                      {rule.threshold && (
                        <span className="text-body text-[9px] font-mono">${rule.threshold.toLocaleString()}</span>
                      )}
                    </div>
                  </div>
                  <button onClick={() => handleToggle(rule.id)}
                    className={`text-[8px] px-1.5 py-0.5 rounded border transition-colors ${
                      rule.active
                        ? 'text-gain border-gain/30 bg-gain/10'
                        : 'text-subtle border-border-base bg-hover'
                    }`}>
                    {rule.active ? 'ON' : 'OFF'}
                  </button>
                  <button onClick={() => handleDelete(rule.id)}
                    className="text-subtle hover:text-loss text-[11px] transition-colors">×</button>
                </div>
              ))}
            </>
          )}
        </div>
      </motion.div>
      )}
    </AnimatePresence>
  )
}
