'use client'
// components/NewsFeed.tsx
import { useEffect, useState } from 'react'
import { fetchNews } from '@/app/lib/api'

const IMPACT_STYLES = {
  high:   { label: '⚡ High Impact', color: 'text-amber-400' },
  medium: { label: '◆ Medium',       color: 'text-accent-blue' },
  low:    { label: '· Low',           color: 'text-subtle'      },
} as const

const MACRO_VECTOR_STYLES = {
  'hawkish':  { label: 'HAWKISH',  color: 'text-loss',       bg: 'bg-loss/10',      border: 'border-loss/25'       },
  'dovish':   { label: 'DOVISH',   color: 'text-gain',       bg: 'bg-gain/10',      border: 'border-gain/25'       },
  'risk-on':  { label: 'RISK-ON',  color: 'text-gain',       bg: 'bg-gain/10',      border: 'border-gain/25'       },
  'risk-off': { label: 'RISK-OFF', color: 'text-loss',       bg: 'bg-loss/10',      border: 'border-loss/25'       },
  'neutral':  { label: 'NEUTRAL',  color: 'text-muted',      bg: 'bg-hover',        border: 'border-border-base'   },
} as const

export default function NewsFeed() {
  const [news, setNews] = useState<any[]>([])
  useEffect(() => {
    fetchNews().then(setNews).catch(console.error)
  }, [])

  return (
    <div className="bg-card border border-border-base rounded-xl overflow-hidden flex flex-col flex-[1.2]">
      <div className="px-4 py-3 border-b border-border-base flex items-center justify-between">
        <div>
          <span className="text-label text-[10px] font-semibold uppercase tracking-[1.5px]">Macro Intelligence</span>
          <span className="text-subtle text-[8px] ml-2">context-injected</span>
        </div>
        <button className="text-accent-blue text-[9px] hover:text-accent-blue/80 transition-colors">View all</button>
      </div>

      {news.map((item) => {
        const impact = IMPACT_STYLES[item.impact as keyof typeof IMPACT_STYLES]
        const vector = MACRO_VECTOR_STYLES[item.macroVector as keyof typeof MACRO_VECTOR_STYLES]
        return (
          <div
            key={item.headline}
            className="px-4 py-3 border-b border-hover last:border-0 hover:bg-hover transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-1.5 mb-1">
              <span className={`text-[8px] font-bold uppercase tracking-[1px] ${impact.color}`}>
                {impact.label}
              </span>
              <span className="text-border-base text-[8px]">·</span>
              {/* Macro vector badge — 03 */}
              <span className={`text-[7px] font-bold uppercase tracking-wide border rounded px-1 py-0.5 ${vector.color} ${vector.bg} ${vector.border}`}>
                {vector.label}
              </span>
              <span className="text-border-base text-[8px]">·</span>
              <span className="text-subtle text-[8px]">{item.ticker}</span>
            </div>

            <div className="text-body text-[10px] leading-[1.4] font-sans">{item.headline}</div>

            <div className="flex items-center gap-2 mt-1">
              <span className="text-subtle text-[8px] font-sans">{item.source} · {item.ago}</span>
              {item.affectedTickers.length > 0 && (
                <div className="flex items-center gap-1">
                  <span className="text-subtle text-[7px]">affects</span>
                  {item.affectedTickers.map((t: string) => (
                    <span key={t} className="text-accent-blue text-[7px] font-mono">{t}</span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
