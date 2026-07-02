'use client'

import { useEffect, useState } from 'react'
import { fetchNews } from '@/app/lib/api'
import NewsPanel, { type NewsItem } from '@/components/NewsPanel'

const IMPACT_STYLES: Record<string, { label: string; color: string; dot: string }> = {
  high:   { label: 'High Impact', color: 'text-amber-400',   dot: 'bg-amber-400'   },
  medium: { label: 'Medium',      color: 'text-accent-blue', dot: 'bg-accent-blue' },
  low:    { label: 'Low',         color: 'text-subtle',      dot: 'bg-subtle'      },
}

const VECTOR_STYLES: Record<string, { label: string; color: string; bg: string; border: string }> = {
  'hawkish':  { label: 'HAWKISH',  color: 'text-loss', bg: 'bg-loss/10', border: 'border-loss/25'       },
  'dovish':   { label: 'DOVISH',   color: 'text-gain', bg: 'bg-gain/10', border: 'border-gain/25'       },
  'risk-on':  { label: 'RISK-ON',  color: 'text-gain', bg: 'bg-gain/10', border: 'border-gain/25'       },
  'risk-off': { label: 'RISK-OFF', color: 'text-loss', bg: 'bg-loss/10', border: 'border-loss/25'       },
  'neutral':  { label: 'NEUTRAL',  color: 'text-muted', bg: 'bg-hover',  border: 'border-border-base'   },
}

const IMPACT_FILTERS  = ['all', 'high', 'medium', 'low'] as const
const VECTOR_FILTERS  = ['all', 'risk-on', 'risk-off', 'hawkish', 'dovish', 'neutral'] as const

export default function NewsPage() {
  const [news,         setNews]        = useState<NewsItem[]>([])
  const [impactFilter, setImpact]      = useState<string>('all')
  const [vectorFilter, setVector]      = useState<string>('all')
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null)

  useEffect(() => {
    fetchNews().then(setNews).catch(console.error)
    const interval = setInterval(() => fetchNews().then(setNews).catch(console.error), 60_000)
    return () => clearInterval(interval)
  }, [])

  const filtered = news.filter((item) => {
    if (impactFilter !== 'all' && item.impact !== impactFilter) return false
    if (vectorFilter !== 'all' && item.macroVector !== vectorFilter) return false
    return true
  })

  return (
    <div className="p-[18px] flex flex-col gap-3.5 h-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-bright text-[13px] font-bold tracking-wide">Macro Intelligence Feed</h1>
          <p className="text-muted text-[10px] font-sans mt-0.5">{news.length} items · auto-refreshes every 60s</p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-gain animate-pulse" />
          <span className="text-gain text-[9px] font-semibold tracking-widest">LIVE</span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="text-subtle text-[8px] uppercase tracking-[1px] w-14 flex-shrink-0">Impact</span>
          <div className="flex gap-1 flex-wrap">
            {IMPACT_FILTERS.map((f) => (
              <button key={f} onClick={() => setImpact(f)}
                className={`px-2.5 py-1 rounded-md text-[8px] font-semibold uppercase tracking-wide transition-colors border
                  ${impactFilter === f
                    ? 'bg-accent-blue/10 border-accent-blue/40 text-accent-blue'
                    : 'bg-card border-border-base text-muted hover:text-label hover:border-border-hover'
                  }`}>
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-subtle text-[8px] uppercase tracking-[1px] w-14 flex-shrink-0">Vector</span>
          <div className="flex gap-1 flex-wrap">
            {VECTOR_FILTERS.map((f) => (
              <button key={f} onClick={() => setVector(f)}
                className={`px-2.5 py-1 rounded-md text-[8px] font-semibold uppercase tracking-wide transition-colors border
                  ${vectorFilter === f
                    ? 'bg-accent-blue/10 border-accent-blue/40 text-accent-blue'
                    : 'bg-card border-border-base text-muted hover:text-label hover:border-border-hover'
                  }`}>
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Feed */}
      <div className="bg-card border border-border-base rounded-xl overflow-hidden flex flex-col flex-1 min-h-0">
        <div className="px-4 py-2.5 border-b border-border-base flex items-center justify-between flex-shrink-0">
          <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">
            {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
          </span>
        </div>
        <div className="overflow-y-auto flex-1">
          {filtered.length === 0 ? (
            <div className="flex items-center justify-center h-full text-muted text-[10px] font-sans">
              No items match your filters
            </div>
          ) : (
            filtered.map((item) => {
              const impact = IMPACT_STYLES[item.impact]  ?? IMPACT_STYLES.low
              const vector = VECTOR_STYLES[item.macroVector] ?? VECTOR_STYLES.neutral
              return (
                <div key={item.id}
                  onClick={() => setSelectedNews(item)}
                  className="px-4 py-4 border-b border-hover last:border-0 hover:bg-hover transition-colors cursor-pointer group">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${impact.dot}`} />
                    <span className={`text-[8px] font-bold uppercase tracking-[1px] ${impact.color}`}>{impact.label}</span>
                    <span className={`text-[7px] font-bold uppercase tracking-wide border rounded px-1.5 py-0.5 ${vector.color} ${vector.bg} ${vector.border}`}>
                      {vector.label}
                    </span>
                    <span className="text-subtle text-[8px] font-mono ml-auto opacity-0 group-hover:opacity-100 transition-opacity">analysis →</span>
                    <span className="text-subtle text-[8px] font-mono">{item.ticker}</span>
                  </div>
                  <p className="text-body text-[11px] leading-[1.5] font-sans">{item.headline}</p>
                  <div className="flex items-center gap-3 mt-2">
                    <span className="text-subtle text-[8px] font-sans">{item.source} · {item.ago}</span>
                    {item.affectedTickers.length > 0 && (
                      <div className="flex items-center gap-1">
                        <span className="text-subtle text-[7px]">affects</span>
                        {item.affectedTickers.map((t) => (
                          <span key={t} className="text-accent-blue text-[8px] font-mono bg-accent-blue/5 border border-accent-blue/20 rounded px-1">{t}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      <NewsPanel item={selectedNews} onClose={() => setSelectedNews(null)} />
    </div>
  )
}
