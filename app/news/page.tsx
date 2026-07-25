'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { fetchNews } from '@/app/lib/api'
import NewsPanel, { type NewsItem } from '@/components/NewsPanel'
import StockLogo from '@/components/StockLogo'

type Filter = 'for-you' | 'all' | 'high'

const IMPACT_META: Record<string, { label: string; cls: string }> = {
  high:   { label: 'High impact', cls: 'text-loss bg-loss/10 border-loss/25' },
  medium: { label: 'Medium',      cls: 'text-muted bg-hover border-border-base' },
  low:    { label: 'Low',         cls: 'text-subtle bg-hover border-border-base' },
}

const EASE = [0.22, 1, 0.36, 1] as const

export default function NewsPage() {
  const [news, setNews] = useState<NewsItem[]>([])
  const [filter, setFilter] = useState<Filter>('for-you')
  const [selected, setSelected] = useState<NewsItem | null>(null)

  useEffect(() => {
    fetchNews().then(setNews).catch(console.error)
    const t = setInterval(() => fetchNews().then(setNews).catch(console.error), 60_000)
    return () => clearInterval(t)
  }, [])

  const visible = news.filter((n) => {
    if (filter === 'for-you') return n.relevant
    if (filter === 'high') return n.impact === 'high'
    return true
  })

  const featured = visible.find((n) => n.impact === 'high') ?? visible[0]
  const rest = visible.filter((n) => n !== featured)

  const FILTERS: { key: Filter; label: string }[] = [
    { key: 'for-you', label: 'For you' },
    { key: 'all', label: 'All markets' },
    { key: 'high', label: 'High impact' },
  ]

  return (
    <div className="overflow-y-auto h-full">
      <div className="max-w-3xl mx-auto px-6 sm:px-8 py-10 flex flex-col gap-6">
        <div>
          <h1 className="text-bright text-[18px] font-semibold">News</h1>
          <p className="text-muted text-[12px] mt-1">Ranked by how much it moves the stocks you own and watch.</p>
        </div>

        {/* Filter pills */}
        <div className="flex gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`glass-btn text-[12px] font-medium rounded-lg px-3.5 py-1.5 transition-colors border ${
                filter === f.key
                  ? 'bg-accent-teal text-page border-accent-teal'
                  : 'text-label border-border-base hover:border-border-hover'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Keyed by filter so switching tabs animates the whole feed in */}
        <motion.div
          key={filter}
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
          className="flex flex-col gap-6"
        >
        {visible.length === 0 ? (
          <p className="text-subtle text-[12px] py-8 text-center">
            {filter === 'for-you' ? 'No news yet about stocks you follow. Add some on the Markets tab.' : 'No stories right now.'}
          </p>
        ) : (
          <>
            {/* Featured story */}
            {featured && (
              <motion.button
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}
                onClick={() => setSelected(featured)}
                className="text-left border rounded-2xl p-5 sm:p-6 transition-colors hover:border-border-hover"
                style={{ borderColor: featured.relevant ? 'color-mix(in srgb, var(--color-accent-teal) 30%, transparent)' : 'var(--color-border-base)', background: '#0b0d0c' }}
              >
                <div className="flex items-center gap-2 mb-3 flex-wrap">
                  <span className={`text-[9px] font-semibold border rounded-md px-1.5 py-0.5 ${IMPACT_META[featured.impact]?.cls ?? IMPACT_META.low.cls}`}>
                    {IMPACT_META[featured.impact]?.label ?? 'News'}
                  </span>
                  {featured.relevant && (
                    <span className="text-[9px] font-semibold text-accent-teal bg-accent-teal/10 border border-accent-teal/25 rounded-md px-1.5 py-0.5">
                      AFFECTS YOUR STOCKS
                    </span>
                  )}
                </div>
                <div className="text-bright text-[17px] font-semibold leading-snug">{featured.headline}</div>
                <div className="flex items-center gap-2 mt-4 flex-wrap">
                  <span className="text-muted text-[11px]">{featured.source} · {featured.ago}</span>
                  {featured.affectedTickers.length > 0 && (
                    <span className="ml-auto flex items-center gap-1.5">
                      {featured.affectedTickers.slice(0, 4).map((t) => (
                        <span key={t} className="flex items-center gap-1 text-[10px] font-mono text-gain bg-gain/10 rounded px-1.5 py-0.5">
                          <StockLogo ticker={t} size={12} />{t}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
              </motion.button>
            )}

            {/* Feed */}
            <div className="flex flex-col">
              {rest.map((item, i) => (
                <motion.button
                  key={item.id ?? item.headline}
                  initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i * 0.03, 0.3), duration: 0.3, ease: EASE }}
                  onClick={() => setSelected(item)}
                  className="group flex gap-3.5 py-4 border-b border-border-base/60 last:border-0 text-left hover:bg-hover/30 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="flex-shrink-0 pt-0.5">
                    <StockLogo ticker={item.ticker} size={30} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-[8px] font-semibold border rounded px-1.5 py-0.5 ${IMPACT_META[item.impact]?.cls ?? IMPACT_META.low.cls}`}>
                        {IMPACT_META[item.impact]?.label?.toUpperCase() ?? 'NEWS'}
                      </span>
                      <span className="text-muted text-[10px] font-mono">{item.ticker}</span>
                      {item.relevant && <span className="text-accent-teal text-[8px] font-semibold">· YOURS</span>}
                    </div>
                    <div className="text-body text-[14px] leading-snug group-hover:text-bright transition-colors">{item.headline}</div>
                    <div className="text-muted text-[11px] mt-1.5">{item.source} · {item.ago}</div>
                  </div>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                    className="text-subtle opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 self-center">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </motion.button>
              ))}
            </div>
          </>
        )}
        </motion.div>
      </div>

      <NewsPanel item={selected} onClose={() => setSelected(null)} />
    </div>
  )
}
