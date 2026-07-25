// app/lib/api.ts
import { authFetch } from './auth'
import { API_BASE as BASE } from './config'

// ─── Portfolio ────────────────────────────────────────────────────────────────

export async function fetchPositions() {
  const res = await authFetch(`${BASE}/portfolio/positions`, { cache: 'no-store' })
  if (!res.ok) throw new Error("Failed to fetch positions")
  return res.json()
}

export async function fetchBrokers() {
  const res = await authFetch(`${BASE}/portfolio/brokers`, { cache: 'no-store' })
  if (!res.ok) throw new Error("Failed to fetch brokers")
  return res.json()
}

// ─── Market ───────────────────────────────────────────────────────────────────

export async function fetchMetrics() {
  const res = await authFetch(`${BASE}/market/metrics`, { cache: 'no-store' })
  if (!res.ok) throw new Error("Failed to fetch metrics")
  return res.json()
}

export async function fetchSectors() {
  const res = await authFetch(`${BASE}/market/sectors`, { cache: 'no-store' })
  if (!res.ok) throw new Error("Failed to fetch sectors")
  return res.json()
}

export async function fetchRegime() {
  const res = await fetch(`${BASE}/market/regime`, { cache: 'no-store' })
  if (!res.ok) throw new Error("Failed to fetch market regime")
  return res.json()
}

export async function fetchMacro() {
  const res = await fetch(`${BASE}/market/macro`, { cache: 'no-store' })
  if (!res.ok) throw new Error("Failed to fetch macro context")
  return res.json()
}

export async function fetchExecutionWindow() {
  const res = await fetch(`${BASE}/market/execution-window`, { cache: 'no-store' })
  if (!res.ok) throw new Error("Failed to fetch execution window")
  return res.json()
}

export async function fetchCrossAssets() {
  const res = await fetch(`${BASE}/market/cross-assets`, { cache: 'no-store' })
  if (!res.ok) throw new Error("Failed to fetch cross-asset data")
  return res.json()
}

export async function fetchSectorMomentum() {
  const res = await fetch(`${BASE}/market/sector-momentum`, { cache: 'no-store' })
  if (!res.ok) throw new Error("Failed to fetch sector momentum")
  return res.json()
}

export async function fetchChart(ticker: string, period: string) {
  const res = await fetch(`${BASE}/market/chart/${encodeURIComponent(ticker)}?period=${period}`, { cache: 'no-store' })
  if (!res.ok) throw new Error("Failed to fetch chart data")
  return res.json()
}

// ─── News ─────────────────────────────────────────────────────────────────────

export async function fetchNews(limit = 40) {
  const res = await authFetch(`${BASE}/news?limit=${limit}`, { cache: 'no-store' })
  if (!res.ok) throw new Error("Failed to fetch news")
  return res.json()
}

export async function* streamNewsAnalysis(itemId: number): AsyncGenerator<string> {
  const res = await authFetch(`${BASE}/news/${itemId}/analyze`, { cache: 'no-store' })
  if (!res.ok || !res.body) throw new Error("Analysis failed")
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    yield decoder.decode(value)
  }
}

// ─── Agents ───────────────────────────────────────────────────────────────────

export type ChatMessage = { role: "user" | "assistant"; content: string }

/** Error that keeps the HTTP status so the UI can tell "plan-gated" (403) from "backend down". */
export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

export async function* streamChat(
  agentId: string,
  messages: ChatMessage[],
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const res = await authFetch(`${BASE}/agents/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agent_id: agentId, messages }),
    signal,
  })
  if (!res.ok || !res.body) throw new ApiError("Chat failed", res.status)
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    yield decoder.decode(value)
  }
}

export async function* streamBriefing(signal?: AbortSignal): AsyncGenerator<string> {
  const res = await authFetch(`${BASE}/agents/briefing`, { signal })
  if (!res.ok || !res.body) throw new ApiError("Briefing failed", res.status)
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    yield decoder.decode(value)
  }
}

// ─── Watchlist (free tier) ────────────────────────────────────────────────────

export type WatchlistQuote = {
  ticker: string
  price: number | null
  day_change_pct: number | null
  added_at: string | null
}

export async function fetchWatchlist(): Promise<WatchlistQuote[]> {
  const res = await authFetch(`${BASE}/watchlist`, { cache: 'no-store' })
  if (!res.ok) return []
  return res.json()
}

export async function addToWatchlist(ticker: string): Promise<WatchlistQuote> {
  const res = await authFetch(`${BASE}/watchlist`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticker }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.detail ?? 'Could not add ticker')
  }
  return res.json()
}

export async function removeFromWatchlist(ticker: string): Promise<void> {
  await authFetch(`${BASE}/watchlist/${encodeURIComponent(ticker)}`, { method: 'DELETE' })
}

export type SymbolResult = {
  symbol: string
  name: string
  exchange: string
  type: string
}

export async function searchSymbols(q: string): Promise<SymbolResult[]> {
  if (!q.trim()) return []
  const res = await fetch(`${BASE}/market/search?q=${encodeURIComponent(q)}`)
  if (!res.ok) return []
  return res.json()
}

export type Insight = {
  kind: string
  severity: 'info' | 'warning' | 'positive'
  title: string
  detail: string
  ticker: string | null
}

export async function fetchInsights(): Promise<Insight[]> {
  const res = await authFetch(`${BASE}/portfolio/insights`, { cache: 'no-store' })
  if (!res.ok) return []
  return res.json()
}

export type TrendPoint = { t: string; v: number }
export type PortfolioTrend = {
  period: string
  points: TrendPoint[]
  start_value: number
  end_value: number
  change: number
  change_pct: number
}

export async function fetchTrend(period = '1mo'): Promise<PortfolioTrend> {
  const res = await authFetch(`${BASE}/portfolio/trend?period=${period}`, { cache: 'no-store' })
  if (!res.ok) throw new Error('Failed to fetch trend')
  return res.json()
}

export type TrendingStock = {
  symbol: string
  name: string
  price: number
  change_pct: number
  spark: number[]
}

export async function fetchTrending(count = 6): Promise<TrendingStock[]> {
  const res = await authFetch(`${BASE}/market/trending?count=${count}`, { cache: 'no-store' })
  if (!res.ok) return []
  return res.json()
}

export async function fetchTickerNews(ticker: string, limit = 4) {
  const res = await authFetch(`${BASE}/news/ticker/${encodeURIComponent(ticker)}?limit=${limit}`, { cache: 'no-store' })
  if (!res.ok) return []
  return res.json()
}

export async function* streamStockTake(ticker: string): AsyncGenerator<string> {
  const res = await authFetch(`${BASE}/stock/${encodeURIComponent(ticker)}/take`, { cache: 'no-store' })
  if (!res.ok || !res.body) throw new Error('take failed')
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    yield decoder.decode(value)
  }
}

export async function fetchNewsById(id: number) {
  const res = await authFetch(`${BASE}/news/${id}`, { cache: 'no-store' })
  if (!res.ok) return null
  return res.json()
}
