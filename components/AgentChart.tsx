'use client'

import { motion, useReducedMotion } from 'framer-motion'

export type AgentChartSpec = {
  type: 'bar' | 'donut' | 'line' | 'gauge' | 'table'
  title?: string
  // bar | donut | line
  labels?: string[]
  values?: number[]
  format?: 'usd' | 'percent' | 'number'
  // gauge (0..max score with a label, e.g. valuation)
  value?: number
  max?: number
  label?: string
  // table (comparison / t-chart)
  columns?: string[]
  rows?: string[][]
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
    if (!s || typeof s !== 'object') return null
    const title = typeof s.title === 'string' ? s.title : undefined
    const format = ['usd', 'percent', 'number'].includes(s.format) ? s.format : 'number'

    if (s.type === 'gauge') {
      if (typeof s.value !== 'number' || !isFinite(s.value)) return null
      const max = typeof s.max === 'number' && s.max > 0 ? s.max : 100
      return { type: 'gauge', title, format, value: s.value, max,
        label: typeof s.label === 'string' ? s.label : undefined }
    }

    if (s.type === 'table') {
      if (!Array.isArray(s.columns) || !Array.isArray(s.rows)) return null
      const columns = s.columns.map(String).slice(0, 5)
      if (columns.length < 2) return null
      const rows = s.rows
        .filter((r: unknown) => Array.isArray(r))
        .slice(0, 10)
        .map((r: unknown[]) => r.map(String).slice(0, columns.length))
      if (rows.length < 1) return null
      return { type: 'table', title, columns, rows }
    }

    // bar | donut | line share labels+values
    if (!Array.isArray(s.labels) || !Array.isArray(s.values)) return null
    if (s.labels.length !== s.values.length || s.labels.length < 2 || s.labels.length > 12) return null
    if (!s.values.every((v: unknown) => typeof v === 'number' && isFinite(v as number))) return null
    const type = s.type === 'donut' ? 'donut' : s.type === 'line' ? 'line' : 'bar'
    if (type !== 'line' && s.labels.length > 8) return null
    return { type, title, labels: s.labels.map(String), values: s.values as number[], format }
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
  const values = spec.values ?? []
  const labels = spec.labels ?? []
  const maxAbs = Math.max(...values.map(Math.abs), 1)

  // ── Gauge: single score on an arc (valuation, probability, conviction) ──
  if (spec.type === 'gauge') {
    const max = spec.max ?? 100
    const frac = Math.min(Math.max(spec.value ?? 0, 0), max) / max
    const R = 40, C = Math.PI * R // semicircle
    const color = frac < 0.4 ? 'var(--color-gain)' : frac < 0.7 ? '#f59e0b' : 'var(--color-loss)'
    return (
      <div className="my-2.5 bg-panel border border-border-base rounded-xl p-3.5">
        {spec.title && <div className="text-label text-[10px] font-semibold mb-2">{spec.title}</div>}
        <div className="flex items-center gap-4">
          <svg width="96" height="56" viewBox="0 0 96 56" className="flex-shrink-0">
            <path d="M 8 52 A 40 40 0 0 1 88 52" fill="none" stroke="var(--color-border-base)" strokeWidth="8" strokeLinecap="round" />
            <motion.path
              d="M 8 52 A 40 40 0 0 1 88 52" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
              strokeDasharray={C}
              initial={reduced ? { strokeDashoffset: C * (1 - frac) } : { strokeDashoffset: C }}
              animate={{ strokeDashoffset: C * (1 - frac) }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            />
            <text x="48" y="48" textAnchor="middle" className="font-mono" fontSize="15" fontWeight="700" fill="var(--color-text-bright, #fff)">
              {fmt(spec.value ?? 0, spec.format)}
            </text>
          </svg>
          {spec.label && <div className="text-body text-[10px] leading-relaxed">{spec.label}</div>}
        </div>
      </div>
    )
  }

  // ── Table: side-by-side comparison (comps, scenarios, bull vs bear) ──
  if (spec.type === 'table') {
    return (
      <div className="my-2.5 bg-panel border border-border-base rounded-xl p-3.5 overflow-x-auto">
        {spec.title && <div className="text-label text-[10px] font-semibold mb-2.5">{spec.title}</div>}
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {(spec.columns ?? []).map((c, i) => (
                <th key={i} className={`text-subtle text-[8px] font-semibold uppercase tracking-[0.8px] pb-1.5 border-b border-border-base ${i === 0 ? 'text-left' : 'text-right'}`}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(spec.rows ?? []).map((row, ri) => (
              <motion.tr
                key={ri}
                initial={reduced ? undefined : { opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.08 + ri * 0.06, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              >
                {row.map((cell, ci) => (
                  <td key={ci} className={`py-1.5 text-[10px] border-b border-border-base/40 last-row:border-0 ${
                    ci === 0 ? 'text-body text-left pr-3' : 'text-bright font-mono tabular-nums text-right pl-3'
                  }`}>{cell}</td>
                ))}
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  // ── Line: trend over ordered points (price path, scenario curve) ──
  if (spec.type === 'line') {
    const W = 280, H = 72
    const min = Math.min(...values), maxV = Math.max(...values)
    const range = maxV - min || 1
    const pts = values.map((v, i) => [
      (i / (values.length - 1)) * W,
      H - 8 - ((v - min) / range) * (H - 16),
    ])
    const path = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
    const up = values[values.length - 1] >= values[0]
    const stroke = up ? 'var(--color-gain)' : 'var(--color-loss)'
    return (
      <div className="my-2.5 bg-panel border border-border-base rounded-xl p-3.5">
        {spec.title && <div className="text-label text-[10px] font-semibold mb-2">{spec.title}</div>}
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }}>
          <defs>
            <clipPath id={`line-reveal-${labels[0]}-${values.length}`}>
              <motion.rect x="0" y="0" height={H}
                initial={reduced ? { width: W } : { width: 0 }}
                animate={{ width: W }}
                transition={{ duration: 0.8, ease: 'easeOut' }} />
            </clipPath>
          </defs>
          <g clipPath={`url(#line-reveal-${labels[0]}-${values.length})`}>
            <path d={`${path} L${W},${H} L0,${H} Z`} fill={stroke} opacity="0.08" />
            <path d={path} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <motion.circle
            cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="3" fill={stroke}
            initial={reduced ? undefined : { opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.75, duration: 0.25 }}
          />
        </svg>
        <div className="flex justify-between mt-1.5">
          <span className="text-subtle text-[9px]">{labels[0]}</span>
          <span className="text-bright text-[10px] font-mono font-semibold">{fmt(values[values.length - 1], spec.format)}</span>
          <span className="text-subtle text-[9px]">{labels[labels.length - 1]}</span>
        </div>
      </div>
    )
  }

  if (spec.type === 'donut') {
    const total = values.reduce((a, b) => a + Math.abs(b), 0) || 1
    const R = 26
    const C = 2 * Math.PI * R
    let offset = 0
    return (
      <div className="my-2.5 bg-panel border border-border-base rounded-xl p-3.5">
        {spec.title && <div className="text-label text-[10px] font-semibold mb-2.5">{spec.title}</div>}
        <div className="flex items-center gap-4">
          <svg width="68" height="68" viewBox="0 0 68 68" className="flex-shrink-0 -rotate-90">
            <circle cx="34" cy="34" r={R} fill="none" stroke="var(--color-border-base)" strokeWidth="9" />
            {values.map((v, i) => {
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
            {labels.map((label, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                <span className="text-body text-[10px] truncate flex-1">{label}</span>
                <span className="text-bright text-[10px] font-mono font-semibold tabular-nums">{fmt(values[i], spec.format)}</span>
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
        {labels.map((label, i) => {
          const v = values[i]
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
