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
