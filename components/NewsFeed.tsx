'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { fetchNews } from '@/app/lib/api'
import type { NewsItem } from '@/components/NewsPanel'
import StockLogo from '@/components/StockLogo'

const IMPACT_STYLES = {
  high:   { label: '⚡ High Impact', color: 'text-amber-400'   },
  medium: { label: '◆ Medium',       color: 'text-accent-blue' },
  low:    { label: '· Low',           color: 'text-subtle'      },
} as const

const MACRO_VECTOR_STYLES = {
  'hawkish':  { label: 'HAWKISH',  color: 'text-loss',  bg: 'bg-loss/10',  border: 'border-loss/25'      },
  'dovish':   { label: 'DOVISH',   color: 'text-gain',  bg: 'bg-gain/10',  border: 'border-gain/25'      },
  'risk-on':  { label: 'RISK-ON',  color: 'text-gain',  bg: 'bg-gain/10',  border: 'border-gain/25'      },
  'risk-off': { label: 'RISK-OFF', color: 'text-loss',  bg: 'bg-loss/10',  border: 'border-loss/25'      },
  'neutral':  { label: 'NEUTRAL',  color: 'text-muted', bg: 'bg-hover',    border: 'border-border-base'  },
} as const

type Props = {
  onSelect: (item: NewsItem) => void
}

export default function NewsFeed({ onSelect }: Props) {
  const [news, setNews] = useState<NewsItem[]>([])

  useEffect(() => {
    fetchNews().then(setNews).catch(console.error)
  }, [])

  return (
    <div className="bg-card border border-border-base rounded-xl overflow-hidden flex flex-col flex-[1.2]">
      <div className="px-4 py-3 border-b border-border-base flex items-center justify-between flex-shrink-0">
        <div>
          <span className="text-label text-[10px] font-semibold uppercase tracking-[1.5px]">Macro Intelligence</span>
          <span className="text-subtle text-[8px] ml-2">context-injected</span>
        </div>
        <Link href="/news"
          className="text-accent-blue text-[9px] hover:text-accent-blue/80 transition-colors hover:underline">
          View all →
        </Link>
      </div>

      <div className="overflow-y-auto flex-1">
        {news.map((item) => {
          const impact = IMPACT_STYLES[item.impact as keyof typeof IMPACT_STYLES]
          const vector = MACRO_VECTOR_STYLES[item.macroVector as keyof typeof MACRO_VECTOR_STYLES]
          return (
            <div
              key={item.id ?? item.headline}
              onClick={() => onSelect(item)}
              className="px-4 py-3 border-b border-hover last:border-0 hover:bg-hover transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-1.5 mb-1">
                <span className={`text-[8px] font-bold uppercase tracking-[1px] ${impact?.color}`}>
                  {impact?.label}
                </span>
                <span className="text-border-base text-[8px]">·</span>
                <span className={`text-[7px] font-bold uppercase tracking-wide border rounded px-1 py-0.5 ${vector?.color} ${vector?.bg} ${vector?.border}`}>
                  {vector?.label}
                </span>
                <span className="text-border-base text-[8px]">·</span>
                <StockLogo ticker={item.ticker} size={12} />
                <span className="text-subtle text-[8px]">{item.ticker}</span>
                {item.relevant && (
                  <span className="text-[6px] font-bold uppercase tracking-wide bg-accent-teal/10 border border-accent-teal/30 text-accent-teal rounded px-1 py-0.5">
                    yours
                  </span>
                )}
                <span className="ml-auto text-subtle text-[7px] opacity-0 group-hover:opacity-100 transition-opacity">
                  analysis →
                </span>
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
    </div>
  )
}
