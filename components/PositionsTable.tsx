'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import type { Position } from '@/data/mock'
import { fetchPositions } from '@/app/lib/api'
import StockLogo from '@/components/StockLogo'

const SIGNAL_STYLES: Record<string, { label: string; bg: string; border: string; text: string }> = {
  'strong-buy': { label: 'STR BUY', bg: 'bg-gain/20',      border: 'border-gain/50',        text: 'text-gain'       },
  'buy':        { label: 'BUY',     bg: 'bg-gain/10',      border: 'border-gain/30',        text: 'text-gain'       },
  'hold':       { label: 'HOLD',    bg: 'bg-amber-400/10', border: 'border-amber-400/30',   text: 'text-amber-400'  },
  'watch':      { label: 'WATCH',   bg: 'bg-subtle/10',    border: 'border-border-base',    text: 'text-muted'      },
  'sell':       { label: 'SELL',    bg: 'bg-loss/10',      border: 'border-loss/30',        text: 'text-loss'       },
}
const SIGNAL_FALLBACK = { label: 'HOLD', bg: 'bg-amber-400/10', border: 'border-amber-400/30', text: 'text-amber-400' }

const CROWD_STYLES: Record<string, { text: string; bar: string }> = {
  'contrarian':    { text: 'text-gain',       bar: 'bg-gain'       },
  'unique':        { text: 'text-gain',       bar: 'bg-gain'       },
  'moderate':      { text: 'text-amber-400',  bar: 'bg-amber-400'  },
  'crowded':       { text: 'text-orange-400', bar: 'bg-orange-400' },
  'very crowded':  { text: 'text-loss',       bar: 'bg-loss'       },
  'saturated':     { text: 'text-loss',       bar: 'bg-loss'       },
}
const CROWD_FALLBACK = { text: 'text-amber-400', bar: 'bg-amber-400' }

function XSEDrawer({ pos }: { pos: Position }) {
  return (
    <div className="px-4 py-3 bg-panel border-t border-border-base">
      {/* Signal narrative */}
      <div className="mb-3">
        <span className="text-subtle text-[8px] uppercase tracking-[1px]">Signal Narrative</span>
        <p className="text-body text-[10px] leading-[1.5] font-sans mt-1">{pos.signalNarrative}</p>
      </div>

      {/* Factors */}
      <div className="mb-3">
        <span className="text-subtle text-[8px] uppercase tracking-[1px]">Signal Factors</span>
        <div className="mt-1.5 flex flex-col gap-1">
          {pos.signalFactors.map((f) => (
            <div key={f.name} className="flex items-center gap-2">
              <span className={`text-[9px] ${f.fired ? 'text-gain' : 'text-muted'}`}>
                {f.fired ? '✓' : '○'}
              </span>
              <span className={`text-[9px] flex-1 ${f.fired ? 'text-label' : 'text-muted'}`}>{f.name}</span>
              <span className="text-subtle text-[8px]">{f.reliability}% reliable</span>
            </div>
          ))}
        </div>
      </div>

      {/* Confidence interval */}
      <div className="flex items-center gap-4">
        <div>
          <span className="text-subtle text-[8px] uppercase tracking-[1px]">Confidence Interval</span>
          <div className="mt-0.5 font-mono text-[10px] text-bright">
            {pos.confidenceInterval[0] >= 0 ? '+' : ''}{pos.confidenceInterval[0]}%
            {' → '}
            {pos.confidenceInterval[1] >= 0 ? '+' : ''}{pos.confidenceInterval[1]}%
          </div>
        </div>
        <div>
          <span className="text-subtle text-[8px] uppercase tracking-[1px]">Signal Strength</span>
          <div className="mt-1 flex items-center gap-1.5">
            <div className="w-24 h-1 bg-hover rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-accent-blue"
                style={{ width: `${pos.signalStrength}%` }}
              />
            </div>
            <span className="font-mono text-[9px] text-bright">{pos.signalStrength}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function PositionRow({ pos, index }: { pos: Position; index: number }) {
  const [expanded, setExpanded] = useState(false)
  const signal = SIGNAL_STYLES[pos.signal] ?? SIGNAL_FALLBACK
  const crowd = CROWD_STYLES[pos.crowdLabel] ?? CROWD_FALLBACK

  return (
    <>
      <motion.div
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: index * 0.04, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        onClick={() => setExpanded(!expanded)}
        className="grid grid-cols-[2fr_1fr_1fr_0.8fr_0.8fr_1fr_1fr] px-4 py-2.5 border-b border-hover last:border-0 items-center hover:bg-hover transition-colors cursor-pointer"
      >
        {/* Symbol */}
        <div className="flex items-center gap-2">
          <StockLogo ticker={pos.ticker} size={22} />
          <span className={`text-[7px] font-bold uppercase tracking-wide border rounded px-1 py-0.5 ${signal.bg} ${signal.border} ${signal.text}`}>
            {signal.label}
          </span>
          <div>
            <div className="text-bright text-[12px] font-bold">{pos.ticker}</div>
            <div className="text-muted text-[9px] mt-0.5">{pos.company}</div>
          </div>
        </div>

        {/* Shares */}
        <span className="text-label text-[11px]">{pos.shares}</span>

        {/* Value */}
        <span className="text-label text-[11px]">{pos.value}</span>

        {/* Alloc */}
        <div>
          <span className="text-label text-[11px]">{pos.allocation}%</span>
          <div className="h-0.5 rounded-full mt-1" style={{ background: pos.color, width: `${pos.allocation}%` }} />
        </div>

        {/* Day */}
        <span className={`text-[11px] font-medium ${pos.dayChange >= 0 ? 'text-gain' : 'text-loss'}`}>
          {pos.dayChange >= 0 ? '+' : ''}{pos.dayChange.toFixed(2)}%
        </span>

        {/* Crowd Score — 05 */}
        <div>
          <span className={`text-[9px] font-semibold uppercase ${crowd.text}`}>{pos.crowdLabel}</span>
          <div className="h-0.5 rounded-full mt-1 bg-hover overflow-hidden w-16">
            <div className={`h-full rounded-full ${crowd.bar}`} style={{ width: `${pos.crowdScore}%` }} />
          </div>
        </div>

        {/* Expand toggle */}
        <div className="flex justify-end">
          <span className={`text-muted text-[9px] transition-transform ${expanded ? 'rotate-180' : ''}`}>▾</span>
        </div>
      </motion.div>

      {/* XSE Drawer — 01 */}
      {expanded && <XSEDrawer pos={pos} />}
    </>
  )
}

export default function PositionsTable() {
  const [positions, setPositions] = useState<Position[]>([])

  useEffect(() => {
    fetchPositions().then(setPositions).catch(console.error)
  }, [])

  return (
    <div className="flex-[2] bg-card border border-border-base rounded-xl overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-border-base flex items-center justify-between">
        <span className="text-label text-[10px] font-semibold uppercase tracking-[1.5px]">Positions</span>
        <div className="flex items-center gap-2.5">
          <span className="text-subtle text-[9px]">{positions.length} holdings · click row for signal</span>
          <button
            onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))}
            className="text-accent-blue text-[9px] hover:text-accent-blue/80 transition-colors"
          >
            + Add
          </button>
        </div>
      </div>

      {/* Column headers */}
      <div className="grid grid-cols-[2fr_1fr_1fr_0.8fr_0.8fr_1fr_1fr] px-4 py-2 bg-panel border-b border-border-base">
        {['Symbol', 'Shares', 'Value', 'Alloc', 'Day', 'Crowd', ''].map((col) => (
          <span key={col} className="text-subtle text-[9px] uppercase tracking-[1px]">{col}</span>
        ))}
      </div>

      <div className="overflow-y-auto flex-1">
        {positions.map((pos, i) => <PositionRow key={pos.ticker} pos={pos} index={i} />)}
      </div>
    </div>
  )
}
