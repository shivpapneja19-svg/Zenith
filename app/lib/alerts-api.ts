// app/lib/alerts-api.ts
import { authFetch } from './auth'
import { API_BASE } from './config'

export type AlertRule = {
  id: number
  ticker: string
  rule_type: string
  threshold: number | null
  active: boolean
  created_at: string
}

export type TriggeredAlert = {
  id: number
  ticker: string
  title: string
  message: string
  severity: 'critical' | 'warning' | 'info'
  read: boolean
  triggered_at: string
}

export async function fetchUnreadCount(): Promise<number> {
  const res = await authFetch(`${API_BASE}/alerts/unread`)
  if (!res.ok) return 0
  const data = await res.json()
  return data.count
}

export async function fetchAlertFeed(): Promise<TriggeredAlert[]> {
  const res = await authFetch(`${API_BASE}/alerts/feed`)
  if (!res.ok) return []
  return res.json()
}

export async function fetchRules(): Promise<AlertRule[]> {
  const res = await authFetch(`${API_BASE}/alerts/rules`)
  if (!res.ok) return []
  return res.json()
}

export async function createRule(ticker: string, rule_type: string, threshold?: number): Promise<AlertRule> {
  const res = await authFetch(`${API_BASE}/alerts/rules`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticker, rule_type, threshold }),
  })
  if (!res.ok) throw new Error('Failed to create rule')
  return res.json()
}

export async function deleteRule(id: number): Promise<void> {
  await authFetch(`${API_BASE}/alerts/rules/${id}`, { method: 'DELETE' })
}

export async function toggleRule(id: number): Promise<AlertRule> {
  const res = await authFetch(`${API_BASE}/alerts/rules/${id}/toggle`, { method: 'PATCH' })
  if (!res.ok) throw new Error('Failed to toggle rule')
  return res.json()
}

export async function markAllRead(): Promise<void> {
  await authFetch(`${API_BASE}/alerts/read-all`, { method: 'POST' })
}

export async function markRead(id: number): Promise<void> {
  await authFetch(`${API_BASE}/alerts/read/${id}`, { method: 'POST' })
}

// ─── Desktop notifications ────────────────────────────────────────────────────

const _notified = new Set<number>()
let _primed = false

/** Mark the current backlog as seen so a page load never re-notifies old alerts. */
export function primeDesktopNotifications(alerts: TriggeredAlert[]) {
  for (const a of alerts) _notified.add(a.id)
  _primed = true
}

/** Fire a desktop notification for each new unread alert (once per alert). */
export function notifyDesktop(alerts: TriggeredAlert[]) {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (!_primed || Notification.permission !== 'granted') return
  for (const a of alerts) {
    if (a.read || _notified.has(a.id)) continue
    _notified.add(a.id)
    try {
      new Notification(a.title, {
        body: a.message,
        tag: `zenith-alert-${a.id}`,
        icon: '/favicon.ico',
      })
    } catch { /* some browsers require a service worker; in-app feed still works */ }
  }
}

export async function requestNotifyPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'denied'
  if (Notification.permission === 'default') return Notification.requestPermission()
  return Notification.permission
}
