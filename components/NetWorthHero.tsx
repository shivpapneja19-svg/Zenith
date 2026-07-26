'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { fetchTrend, type PortfolioTrend } from '@/app/lib/api'
import AnimatedNumber from './anim/AnimatedNumber'

const PERIODS = [
  { key: '1d', label: '1D', api: '1d', word: 'day' },
  { key: '1w', label: '1W', api: '5d', word: 'week' },
  { key: '1m', label: '1M', api: '1mo', word: 'month' },
  { key: '3m', label: '3M', api: '3mo', word: 'quarter' },
  { key: '1y', label: '1Y', api: '1y', word: 'year' },
] as const

const EASE = [0.22, 1, 0.36, 1] as const
const SPRING = { type: 'spring', stiffness: 320, damping: 28 } as const
const POP_SPRING = { type: 'spring', stiffness: 420, damping: 16 } as const

type PeriodApi = (typeof PERIODS)[number]['api']
type Range = { start: number; end: number }

function fmtDate(t: string, periodApi: PeriodApi) {
  const d = new Date(t)
  if (periodApi === '1d') return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (periodApi === '5d') return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export default function NetWorthHero() {
  const reduced = useReducedMotion()
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(PERIODS[2]) // default 1M
  const [trend, setTrend] = useState<PortfolioTrend | null>(null)
  const [loading, setLoading] = useState(true)
  const cache = useRef<Record<string, PortfolioTrend>>({})
  const svgRef = useRef<SVGSVGElement>(null)

  // Interaction: hover shows a single point; press-drag-release locks a range.
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [dragStartIdx, setDragStartIdx] = useState<number | null>(null)
  const [dragCurrentIdx, setDragCurrentIdx] = useState<number | null>(null)
  const [lockedRange, setLockedRange] = useState<Range | null>(null)
  // Mirrors dragCurrentIdx for the window-level mouseup handler below, which
  // is set up once per drag session — reading state directly there would see
  // a stale value from whenever the listener was attached, not the live one.
  const dragCurrentIdxRef = useRef<number | null>(null)

  useEffect(() => {
    // Old point indices don't mean anything against a freshly-fetched series.
    setHoverIdx(null)
    setIsDragging(false)
    setDragStartIdx(null)
    setDragCurrentIdx(null)
    setLockedRange(null)

    const cached = cache.current[period.api]
    if (cached) {
      // Instant swap — no refetch, animation replays immediately
      setTrend(cached)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    fetchTrend(period.api)
      .then((data) => {
        if (cancelled) return
        cache.current[period.api] = data
        setTrend(data)
      })
      .catch(() => { if (!cancelled) setTrend(null) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [period])

  const up = (trend?.change ?? 0) >= 0
  const stroke = up ? 'var(--color-gain)' : 'var(--color-loss)'

  const pts = trend?.points ?? []
  const W = 900, H = 150
  let linePath = '', areaPath = ''
  let coords: [number, number][] = []
  if (pts.length > 1) {
    const vals = pts.map((p) => p.v)
    const min = Math.min(...vals), max = Math.max(...vals)
    const range = max - min || 1
    coords = pts.map((p, i) => {
      const x = (i / (pts.length - 1)) * W
      const y = H - ((p.v - min) / range) * (H - 12) - 6
      return [x, y] as [number, number]
    })
    linePath = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
    areaPath = `${linePath} L${W},${H} L0,${H} Z`
  }

  const endValue = trend?.end_value ?? 0
  const dollars = Math.abs(trend?.change ?? 0)
  const pct = Math.abs(trend?.change_pct ?? 0)

  // Reveal replays only when the DATA changes (not on the period click,
  // which fires before the fetch resolves). Keeps the old chart static
  // until the new one is ready, then wipes it in left-to-right.
  const revealKey = `${period.api}-${pts.length}-${Math.round(endValue)}`

  const idxFromClientX = (clientX: number): number | null => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || pts.length < 2) return null
    const rel = (clientX - rect.left) / rect.width
    return Math.max(0, Math.min(pts.length - 1, Math.round(rel * (pts.length - 1))))
  }

  // Hover-only — while dragging, the window-level listener below owns tracking.
  const onPointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isDragging) return
    const idx = idxFromClientX(e.clientX)
    if (idx == null) return
    if (!lockedRange) setHoverIdx(idx)
  }

  const onPointerDown = (e: React.MouseEvent<SVGSVGElement>) => {
    // Without this, the browser's own text-selection/image-drag gesture
    // fights our mousemove tracking — the selection anchor and our drag
    // state desync, which is exactly what reads as "the drag doesn't start
    // where the cursor is."
    e.preventDefault()
    const idx = idxFromClientX(e.clientX)
    if (idx == null) return
    setIsDragging(true)
    setDragStartIdx(idx)
    setDragCurrentIdx(idx)
    dragCurrentIdxRef.current = idx
    setHoverIdx(null)
  }

  const onPointerLeave = () => {
    setHoverIdx(null)
  }

  // Drag tracking lives on the window, not the (small) SVG element — a real
  // mouse moving quickly routinely leaves a 150px-tall chart mid-drag, and
  // losing the listener there is another way this used to feel "inaccurate."
  useEffect(() => {
    if (!isDragging) return

    const onMove = (e: MouseEvent) => {
      const idx = idxFromClientX(e.clientX)
      if (idx == null) return
      dragCurrentIdxRef.current = idx
      setDragCurrentIdx(idx)
    }
    const onUp = () => {
      const finalIdx = dragCurrentIdxRef.current
      setIsDragging(false)
      if (dragStartIdx != null && finalIdx != null && Math.abs(finalIdx - dragStartIdx) >= 1) {
        setLockedRange({ start: Math.min(dragStartIdx, finalIdx), end: Math.max(dragStartIdx, finalIdx) })
      } else {
        // A trivial click (no real drag distance) dismisses any locked range —
        // this is "tap elsewhere on the chart" to close the range summary.
        setLockedRange(null)
      }
      setDragStartIdx(null)
      setDragCurrentIdx(null)
      dragCurrentIdxRef.current = null
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    // dragStartIdx is read fresh here: it's set in the same batch as
    // isDragging→true, so this effect (keyed on isDragging) always sees the
    // current value for the duration of one drag session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDragging])

  // Live crosshair index — hover, or the in-progress drag head. Suppressed
  // once a range is locked so the two overlays never fight for attention.
  const activeIdx = lockedRange ? null : isDragging ? dragCurrentIdx : hoverIdx
  const activeX = activeIdx != null && coords[activeIdx] ? coords[activeIdx][0] : null
  const activeY = activeIdx != null && coords[activeIdx] ? coords[activeIdx][1] : null

  const bandStart = isDragging ? dragStartIdx : lockedRange?.start ?? null
  const bandEnd = isDragging ? dragCurrentIdx : lockedRange?.end ?? null
  const bandX1 = bandStart != null && coords[bandStart] ? coords[bandStart][0] : null
  const bandX2 = bandEnd != null && coords[bandEnd] ? coords[bandEnd][0] : null

  // Single-point tooltip content (hover only, not mid-drag)
  let pointTooltip: { x: number; label: string; value: string; delta: string; up: boolean } | null = null
  if (!isDragging && hoverIdx != null && pts[hoverIdx] && activeX != null) {
    const p = pts[hoverIdx]
    const prev = hoverIdx > 0 ? pts[hoverIdx - 1] : null
    const dayChange = prev ? p.v - prev.v : null
    const dayChangePct = prev && prev.v ? (dayChange! / prev.v) * 100 : null
    pointTooltip = {
      x: activeX,
      label: fmtDate(p.t, period.api),
      value: `$${Math.round(p.v).toLocaleString()}`,
      // "since previous point", not "that day" — the trend series' interval
      // varies by period (5m/15m/1h/1d), so the point-to-point delta isn't
      // always a full day's change.
      delta: dayChange == null
        ? ''
        : `${dayChange >= 0 ? '▲' : '▼'} $${Math.abs(dayChange).toLocaleString(undefined, { maximumFractionDigits: 0 })} (${Math.abs(dayChangePct ?? 0).toFixed(2)}%) vs previous`,
      up: (dayChange ?? 0) >= 0,
    }
  }

  // Range summary (shown once locked, i.e. after release)
  let rangeTooltip: { x: number; label: string; value: string; up: boolean } | null = null
  if (lockedRange && pts[lockedRange.start] && pts[lockedRange.end] && bandX1 != null && bandX2 != null) {
    const startPt = pts[lockedRange.start]
    const endPt = pts[lockedRange.end]
    const change = endPt.v - startPt.v
    const changePct = startPt.v ? (change / startPt.v) * 100 : 0
    const days = Math.max(1, Math.round((new Date(endPt.t).getTime() - new Date(startPt.t).getTime()) / 86400000))
    rangeTooltip = {
      x: (bandX1 + bandX2) / 2,
      label: `${fmtDate(startPt.t, period.api)} → ${fmtDate(endPt.t, period.api)} · ${days} ${days === 1 ? 'day' : 'days'}`,
      value: `${change >= 0 ? '+' : '-'}$${Math.abs(change).toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
      up: change >= 0,
    }
    rangeTooltip.value += ` (${change >= 0 ? '+' : '-'}${Math.abs(changePct).toFixed(2)}%)`
  }

  type TooltipLine = { text: string; kind: 'label' | 'value' | 'delta' | 'delta-large' }
  const tooltip = rangeTooltip
    ? {
        x: rangeTooltip.x,
        up: rangeTooltip.up,
        lines: [
          { text: rangeTooltip.label, kind: 'label' },
          // A range summary IS a delta, not an absolute value — but it's still
          // the headline number here, so keep it large, just colored.
          { text: rangeTooltip.value, kind: 'delta-large' },
        ] as TooltipLine[],
      }
    : pointTooltip
      ? {
          x: pointTooltip.x,
          up: pointTooltip.up,
          lines: [
            { text: pointTooltip.label, kind: 'label' },
            { text: pointTooltip.value, kind: 'value' },
            pointTooltip.delta ? { text: pointTooltip.delta, kind: 'delta' } : null,
          ].filter(Boolean) as TooltipLine[],
        }
      : null

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
      <div className="text-label text-[12px] mb-1.5">Net worth</div>
      <div className="flex items-baseline gap-1 font-mono text-[clamp(2.5rem,6vw,3.4rem)] font-bold tracking-[-0.02em] text-bright leading-none">
        {loading && !trend ? (
          <span className="text-muted">—</span>
        ) : (
          <>$<AnimatedNumber value={endValue} format={(n) => Math.round(n).toLocaleString()} /></>
        )}
      </div>

      <div className="flex items-center flex-wrap gap-x-5 gap-y-1 mt-3">
        <span className={`text-[13px] font-medium ${up ? 'text-gain' : 'text-loss'}`}>
          {up ? '▲' : '▼'} ${dollars.toLocaleString(undefined, { maximumFractionDigits: 0 })} ({pct.toFixed(2)}%)
        </span>
        <span className="text-muted text-[12px]">this {period.word}</span>

        <div className="ml-auto flex items-center gap-1">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPeriod(p)}
              className={`text-[11px] font-semibold rounded-lg px-2.5 py-1.5 transition-all duration-200 ${
                period.key === p.key
                  ? 'glass-glow bg-accent-teal/12 text-accent-teal border border-accent-teal/30'
                  : 'text-muted hover:text-body border border-transparent'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Trend chart — clip-path wipe reveal (GPU-cheap, no pathLength jank) */}
      <div className="mt-5 h-[150px] w-full relative">
        {pts.length > 1 ? (
          <>
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              // Fade the stale period's chart while the new one loads, so the
              // wipe-in never reads as "wrong graph drawn first, then redrawn"
              className={`w-full h-full overflow-visible transition-opacity duration-200 select-none ${loading ? 'opacity-25' : 'opacity-100'}`}
              style={{ WebkitUserSelect: 'none', userSelect: 'none' }}
              onMouseMove={onPointerMove}
              onMouseDown={onPointerDown}
              onMouseLeave={onPointerLeave}
            >
              <defs>
                <linearGradient id="nw-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={stroke} stopOpacity="0.18" />
                  <stop offset="100%" stopColor={stroke} stopOpacity="0" />
                </linearGradient>
                <clipPath id="nw-reveal">
                  <motion.rect
                    key={revealKey}
                    x="0" y="0" height={H}
                    initial={reduced ? { width: W } : { width: 0 }}
                    animate={{ width: W }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                  />
                </clipPath>
              </defs>
              <g clipPath="url(#nw-reveal)">
                <path d={areaPath} fill="url(#nw-fill)" />
                <path d={linePath} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>

              {/* Drag / locked range — shaded band between the two endpoints.
                  x/width are plain attributes, not part of `animate` — for SVG
                  shapes, Framer Motion can apply an animated x/width as an
                  *additional* CSS transform on top of the attribute value
                  instead of replacing it, which is exactly the kind of bug
                  that produces a consistent rightward offset (the same root
                  cause as the endpoint-dot bug fixed just below, which had
                  the identical fix: stop animating position, full stop). */}
              {bandX1 != null && bandX2 != null && (
                <rect
                  x={Math.min(bandX1, bandX2)}
                  y={0}
                  width={Math.max(1, Math.abs(bandX2 - bandX1))}
                  height={H}
                  fill={stroke}
                  opacity={0.12}
                />
              )}
              {/* Keyed on the actual range indices — not just "locked vs live" —
                  so making a *second* selection mounts a fresh dot instead of
                  animating the old one's position to the new one. That old
                  behavior is what looked like "the dot is stuck to the left":
                  cx was bundled into the same springy transition as the
                  pop-in scale, so a still-settling position read as wrong. */}
              {bandStart != null && coords[bandStart] && (
                <motion.circle
                  key={`band-start-${lockedRange ? `${lockedRange.start}-${lockedRange.end}` : 'live'}`}
                  cx={coords[bandStart][0]}
                  cy={coords[bandStart][1]}
                  r={3.5}
                  fill={stroke}
                  stroke="var(--color-page)"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                  initial={lockedRange && !reduced ? { scale: 0 } : { scale: 1 }}
                  animate={{ scale: 1 }}
                  transition={lockedRange ? POP_SPRING : { duration: 0 }}
                />
              )}
              {bandEnd != null && coords[bandEnd] && (
                <motion.circle
                  key={`band-end-${lockedRange ? `${lockedRange.start}-${lockedRange.end}` : 'live'}`}
                  cx={coords[bandEnd][0]}
                  cy={coords[bandEnd][1]}
                  r={3.5}
                  fill={stroke}
                  stroke="var(--color-page)"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                  initial={lockedRange && !reduced ? { scale: 0 } : { scale: 1 }}
                  animate={{ scale: 1 }}
                  transition={lockedRange ? POP_SPRING : { duration: 0 }}
                />
              )}

              {/* Live hover crosshair — springs toward the cursor rather than snapping */}
              {activeX != null && activeY != null && !lockedRange && (
                <>
                  <motion.line
                    y1={0} y2={H}
                    stroke="var(--color-border-hover)"
                    strokeWidth="1"
                    initial={false}
                    animate={{ x1: activeX, x2: activeX }}
                    transition={reduced ? { duration: 0 } : SPRING}
                  />
                  {!isDragging && !reduced && (
                    <motion.circle
                      cy={activeY}
                      r={4}
                      fill="none"
                      stroke={stroke}
                      strokeWidth="1.5"
                      vectorEffect="non-scaling-stroke"
                      initial={false}
                      animate={{ cx: activeX, r: [4, 9], opacity: [0.6, 0] }}
                      transition={{ cx: SPRING, r: { duration: 1.3, repeat: Infinity, ease: 'easeOut' }, opacity: { duration: 1.3, repeat: Infinity, ease: 'easeOut' } }}
                    />
                  )}
                  <motion.circle
                    cy={activeY}
                    r={4}
                    fill={stroke}
                    stroke="var(--color-page)"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                    initial={false}
                    animate={{ cx: activeX }}
                    transition={reduced ? { duration: 0 } : SPRING}
                  />
                </>
              )}
            </svg>

            {/* Floating tooltip — point value on hover, range delta once locked */}
            {tooltip && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="absolute top-0 glass-depth border border-border-base/60 rounded-lg px-2.5 py-1.5 pointer-events-none shadow-md z-10"
                style={{ left: `calc(${(tooltip.x / W) * 100}% + ${tooltip.x / W < 0.5 ? 10 : -145}px)` }}
              >
                {tooltip.lines.map((line, i) => (
                  <div
                    key={i}
                    className={
                      line.kind === 'label'
                        ? 'text-subtle text-[8.5px] uppercase tracking-[0.5px]'
                        : line.kind === 'value'
                          ? 'text-bright font-mono text-[13px] font-bold'
                          : line.kind === 'delta-large'
                            ? `font-mono text-[13px] font-bold ${tooltip.up ? 'text-gain' : 'text-loss'}`
                            : `text-[9.5px] font-semibold ${tooltip.up ? 'text-gain' : 'text-loss'}`
                    }
                  >
                    {line.text}
                  </div>
                ))}
              </motion.div>
            )}
          </>
        ) : (
          <div className="h-full flex items-center justify-center text-subtle text-[11px]">
            {loading ? 'Loading trend…' : 'Not enough history yet'}
          </div>
        )}
      </div>
    </motion.div>
  )
}
