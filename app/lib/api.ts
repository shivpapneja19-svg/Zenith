// app/lib/api.ts
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1"

// ─── Portfolio ────────────────────────────────────────────────────────────────

export async function fetchPositions() {
  const res = await fetch(`${BASE}/portfolio/positions`, { next: { revalidate: 30 } })
  if (!res.ok) throw new Error("Failed to fetch positions")
  return res.json()
}

export async function fetchBrokers() {
  const res = await fetch(`${BASE}/portfolio/brokers`, { next: { revalidate: 60 } })
  if (!res.ok) throw new Error("Failed to fetch brokers")
  return res.json()
}

// ─── Market ───────────────────────────────────────────────────────────────────

export async function fetchMetrics() {
  const res = await fetch(`${BASE}/market/metrics`, { next: { revalidate: 30 } })
  if (!res.ok) throw new Error("Failed to fetch metrics")
  return res.json()
}

export async function fetchSectors() {
  const res = await fetch(`${BASE}/market/sectors`, { next: { revalidate: 60 } })
  if (!res.ok) throw new Error("Failed to fetch sectors")
  return res.json()
}

export async function fetchRegime() {
  const res = await fetch(`${BASE}/market/regime`, { next: { revalidate: 60 } })
  if (!res.ok) throw new Error("Failed to fetch market regime")
  return res.json()
}

export async function fetchMacro() {
  const res = await fetch(`${BASE}/market/macro`, { next: { revalidate: 300 } })
  if (!res.ok) throw new Error("Failed to fetch macro context")
  return res.json()
}

export async function fetchExecutionWindow() {
  const res = await fetch(`${BASE}/market/execution-window`, { next: { revalidate: 60 } })
  if (!res.ok) throw new Error("Failed to fetch execution window")
  return res.json()
}

// ─── News ─────────────────────────────────────────────────────────────────────

export async function fetchNews() {
  const res = await fetch(`${BASE}/news`, { next: { revalidate: 300 } })
  if (!res.ok) throw new Error("Failed to fetch news")
  return res.json()
}

// ─── Agents ───────────────────────────────────────────────────────────────────

export type ChatMessage = { role: "user" | "assistant"; content: string }

export async function* streamChat(
  agentId: string,
  messages: ChatMessage[],
): AsyncGenerator<string> {
  const res = await fetch(`${BASE}/agents/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agent_id: agentId, messages }),
  })
  if (!res.ok || !res.body) throw new Error("Chat failed")
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    yield decoder.decode(value)
  }
}
