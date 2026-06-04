// app/lib/api.ts
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1"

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

export async function fetchMetrics() {
  const res = await fetch(`${BASE}/market/metrics`, { next: { revalidate: 30 } })
  if (!res.ok) throw new Error("Failed to fetch metrics")
  return res.json()
}

export async function fetchNews() {
  const res = await fetch(`${BASE}/news`, { next: { revalidate: 300 } })
  if (!res.ok) throw new Error("Failed to fetch news")
  return res.json()
}

export async function* streamChat(message: string): AsyncGenerator<string> {
  const res = await fetch(`${BASE}/agents/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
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
