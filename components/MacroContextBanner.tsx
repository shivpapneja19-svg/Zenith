'use client'

import { useEffect, useState } from 'react'
import { fetchMacro, fetchExecutionWindow } from '@/app/lib/api'

type MacroContext = {
  summary: string
  dominant_vector: string
  sources: string[]
  injected_at: string
  portfolio_impact: string
}

type ExecutionWindow = {
  recommended: string
  liquidity_score: number
  projected_slippage: string
  venue_advice: string
}

const VECTOR_STYLES: Record<string, { color: string; border: string; dot: string }> = {
  hawkish:  { color: 'text-loss',  border: 'border-loss/30',     dot: 'bg-loss'  },
  dovish:   { color: 'text-gain',  border: 'border-gain/30',     dot: 'bg-gain'  },
  'risk-on':  { color: 'text-gain',  border: 'border-gain/30',     dot: 'bg-gain'  },
  'risk-off': { color: 'text-loss',  border: 'border-loss/30',     dot: 'bg-loss'  },
  neutral:  { color: 'text-muted', border: 'border-border-base', dot: 'bg-muted' },
}

export default function MacroContextBanner() {
  const [macro, setMacro] = useState<MacroContext | null>(null)
  const [exec, setExec] = useState<ExecutionWindow | null>(null)

  useEffect(() => {
    fetchMacro().then(setMacro).catch(console.error)
    fetchExecutionWindow().then(setExec).catch(console.error)
  }, [])

  if (!macro || !exec) return null

  const vectorStyle = VECTOR_STYLES[macro.dominant_vector] ?? VECTOR_STYLES.neutral

  return (
    <div className={`bg-card border ${vectorStyle.border} rounded-xl px-4 py-3 flex items-start gap-6`}>
      {/* Macro context */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1.5">
          <span className={`w-1.5 h-1.5 rounded-full ${vectorStyle.dot} animate-pulse flex-shrink-0`} />
          <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Macro Context</span>
          <span className={`text-[8px] font-bold uppercase tracking-wide ${vectorStyle.color}`}>
            {macro.dominant_vector.toUpperCase()}
          </span>
          <span className="text-subtle text-[8px] ml-auto">injected {macro.injected_at}</span>
        </div>
        <p className="text-body text-[10px] leading-[1.4] font-sans">{macro.summary}</p>
        <p className={`text-[9px] mt-1 font-sans ${vectorStyle.color}`}>{macro.portfolio_impact}</p>
        <div className="flex items-center gap-1 mt-1">
          <span className="text-subtle text-[8px]">Sources:</span>
          {macro.sources.map((s) => (
            <span key={s} className="text-subtle text-[8px] bg-hover rounded px-1 py-0.5">{s}</span>
          ))}
        </div>
      </div>

      {/* Divider */}
      <div className="w-px self-stretch bg-border-base flex-shrink-0" />

      {/* Execution window */}
      <div className="flex-shrink-0 w-[200px]">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Best Execution Window</span>
        </div>
        <div className="font-mono text-[13px] font-bold text-bright mb-1">{exec.recommended}</div>
        <div className="flex items-center gap-3">
          <div>
            <span className="text-subtle text-[8px]">Liquidity</span>
            <div className="flex items-center gap-1 mt-0.5">
              <div className="w-16 h-1 bg-hover rounded-full overflow-hidden">
                <div className="h-full rounded-full bg-accent-blue" style={{ width: `${exec.liquidity_score}%` }} />
              </div>
              <span className="font-mono text-[8px] text-bright">{exec.liquidity_score}</span>
            </div>
          </div>
          <div>
            <span className="text-subtle text-[8px]">Est. Slippage</span>
            <div className="font-mono text-[10px] text-gain mt-0.5">{exec.projected_slippage}</div>
          </div>
        </div>
        <p className="text-subtle text-[8px] mt-1.5 font-sans leading-[1.4]">{exec.venue_advice}</p>
      </div>
    </div>
  )
}
