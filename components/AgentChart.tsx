'use client'

import { motion, useReducedMotion } from 'framer-motion'

export type AgentChartSpec = {
  type: 'bar' | 'donut'
  title?: string
  labels: string[]
  values: number[]
  format?: 'usd' | 'percent' | 'number'
}

const COLORS = ['#2dd4bf', '#5ba7ff', '#f59e0b', '#a78bfa', '#f87171', '#34d399', '#fb923c', '#818cf8']

function fmt(v: number, format?: string): string {
  if (format === 'usd') return `$${Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
  if (format === 'percent') return `${v.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`
  return v.toLocaleString(undefined, { maximumFractionDigits: 2 })
}

/** Parse a fenced ```chart JSON block into a spec, or null if invalid. */
export function parseChartSpec(json: string): AgentChartSpec | null {
  try {
    const s = JSON.parse(json)
    if (!s || !Array.isArray(s.labels) || !Array.isArray(s.values)) return null
    if (s.labels.length !== s.values.length || s.labels.length < 2 || s.labels.length > 8) return null
    if (!s.values.every((v: unknown) => typeof v === 'number' && isFinite(v as number))) return null
    return {
      type: s.type === 'donut' ? 'donut' : 'bar',
      title: typeof s.title === 'string' ? s.title : undefined,
      labels: s.labels.map(String),
      values: s.values as number[],
      format: ['usd', 'percent', 'number'].includes(s.format) ? s.format : 'number',
    }
  } catch {
    return null
  }
}

/**
 * Inline chart the AI analyst can draw inside a chat reply.
 * Bar for comparisons, donut for parts-of-a-whole. Animated, themed.
 */
export default function AgentChart({ spec }: { spec: AgentChartSpec }) {
  const reduced = useReducedMotion()
  const maxAbs = Math.max(...spec.values.map(Math.abs), 1)

  if (spec.type === 'donut') {
    const total = spec.values.reduce((a, b) => a + Math.abs(b), 0) || 1
    const R = 26
    const C = 2 * Math.PI * R
    let offset = 0
    return (
      <div className="my-2.5 bg-panel border border-border-base rounded-xl p-3.5">
        {spec.title && <div className="text-label text-[10px] font-semibold mb-2.5">{spec.title}</div>}
        <div className="flex items-center gap-4">
          <svg width="68" height="68" viewBox="0 0 68 68" className="flex-shrink-0 -rotate-90">
            <circle cx="34" cy="34" r={R} fill="none" stroke="var(--color-border-base)" strokeWidth="9" />
            {spec.values.map((v, i) => {
              const dash = (Math.abs(v) / total) * C
              const segOffset = offset
              offset += dash
              return (
                <motion.circle
                  key={i}
                  cx="34" cy="34" r={R} fill="none"
                  stroke={COLORS[i % COLORS.length]} strokeWidth="9"
                  strokeDasharray={`${dash} ${C - dash}`}
                  initial={reduced ? undefined : { strokeDashoffset: -C }}
                  animate={{ strokeDashoffset: -segOffset }}
                  transition={{ delay: 0.1 + i * 0.1, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                />
              )
            })}
          </svg>
          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
            {spec.labels.map((label, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                <span className="text-body text-[10px] truncate flex-1">{label}</span>
                <span className="text-bright text-[10px] font-mono font-semibold tabular-nums">{fmt(spec.values[i], spec.format)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  // Bar chart
  return (
    <div className="my-2.5 bg-panel border border-border-base rounded-xl p-3.5">
      {spec.title && <div className="text-label text-[10px] font-semibold mb-2.5">{spec.title}</div>}
      <div className="flex flex-col gap-2">
        {spec.labels.map((label, i) => {
          const v = spec.values[i]
          const pct = (Math.abs(v) / maxAbs) * 100
          const neg = v < 0
          return (
            <div key={i}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-body text-[10px] truncate">{label}</span>
                <span className={`text-[10px] font-mono font-semibold tabular-nums ${neg ? 'text-loss' : 'text-bright'}`}>
                  {fmt(v, spec.format)}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-hover overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: neg ? 'var(--color-loss)' : COLORS[i % COLORS.length] }}
                  initial={reduced ? { width: `${pct}%` } : { width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ delay: 0.1 + i * 0.08, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Split assistant text into prose and chart segments. Incomplete fenced
 * blocks (still streaming) are hidden behind a placeholder so raw JSON
 * never flashes on screen.
 */
export function splitMessageContent(content: string): Array<
  { kind: 'text'; text: string } | { kind: 'chart'; spec: AgentChartSpec } | { kind: 'pending' }
> {
  const out: Array<{ kind: 'text'; text: string } | { kind: 'chart'; spec: AgentChartSpec } | { kind: 'pending' }> = []
  const fence = '```'
  let rest = content

  while (true) {
    const start = rest.indexOf(fence + 'chart')
    if (start === -1) {
      if (rest) out.push({ kind: 'text', text: rest })
      break
    }
    if (start > 0) out.push({ kind: 'text', text: rest.slice(0, start) })
    const afterOpen = rest.slice(start + fence.length + 'chart'.length)
    const end = afterOpen.indexOf(fence)
    if (end === -1) {
      // Block still streaming in
      out.push({ kind: 'pending' })
      break
    }
    const spec = parseChartSpec(afterOpen.slice(0, end).trim())
    if (spec) out.push({ kind: 'chart', spec })
    rest = afterOpen.slice(end + fence.length)
  }
  return out
}
