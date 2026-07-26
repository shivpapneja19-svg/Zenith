'use client'

import { useEffect, useRef, useState } from 'react'
import { fetchTickerNews, streamStockTake } from '@/app/lib/api'

type NewsLite = { id: number; headline: string; source: string; ago: string; impact: string; relevant?: boolean }

const IMPACT_CLS: Record<string, string> = {
  high: 'text-loss bg-loss/10 border-loss/25',
  medium: 'text-muted bg-hover border-border-base',
  low: 'text-subtle bg-hover border-border-base',
}

/**
 * Contextual intelligence for a stock: a streaming AI take plus recent
 * headlines that mention it. Loaded on demand when a stock is opened.
 */
export default function StockIntel({ ticker, onNews }: { ticker: string; onNews?: (id: number) => void }) {
  const [take, setTake] = useState('')
  const [takeLoading, setTakeLoading] = useState(true)
  const [news, setNews] = useState<NewsLite[]>([])
  // Generation counter: only the latest stream may write. Prevents React
  // StrictMode double-mounts (or rapid ticker switches) from running two
  // streams at once and interleaving their text into garbled output.
  const generation = useRef(0)

  useEffect(() => {
    const gen = ++generation.current
    setTake('')
    setTakeLoading(true)
    setNews([])

    fetchTickerNews(ticker, 4).then((n) => {
      if (generation.current === gen) setNews(n)
    }).catch(() => {})

    ;(async () => {
      let buffer = ''
      try {
        for await (const chunk of streamStockTake(ticker)) {
          if (generation.current !== gen) return
          buffer += chunk
          setTake(buffer) // set, never append state — immune to double-writers
        }
      } catch {
        if (generation.current === gen) setTake('Analysis unavailable right now.')
      } finally {
        if (generation.current === gen) setTakeLoading(false)
      }
    })()

    return () => {
      // Invalidate this generation on unmount/re-run (StrictMode fires this)
      if (generation.current === gen) generation.current++
    }
  }, [ticker])

  return (
    <div className="px-5 py-4 flex flex-col gap-5">
      {/* AI take */}
      <div>
        <div className="flex items-center gap-2 mb-2.5">
          <span className="w-5 h-5 rounded-md bg-accent-teal/15 border border-accent-teal/30 flex items-center justify-center">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent-teal)" strokeWidth="2"><path d="M12 3a7 7 0 0 1 7 7c0 2.5-1.5 4.5-3 6l-1 5H9l-1-5c-1.5-1.5-3-3.5-3-6a7 7 0 0 1 7-7z" /></svg>
          </span>
          <span className="text-label text-[11px] font-semibold tracking-wide">Zenith's take on {ticker}</span>
        </div>
        <p className="text-body text-[12px] leading-relaxed">
          {take || (takeLoading ? '' : 'No analysis available.')}
          {takeLoading && <span className="inline-block w-1.5 h-3.5 bg-accent-teal/70 ml-0.5 align-middle animate-pulse" />}
        </p>
        {!takeLoading && take && (
          <p className="text-subtle text-[9px] mt-2">AI-generated analysis, not investment advice.</p>
        )}
      </div>

      {/* Recent news */}
      <div>
        <span className="text-label text-[11px] font-semibold tracking-wide">Recent news</span>
        {news.length === 0 ? (
          <p className="text-subtle text-[11px] mt-2">No recent headlines mentioning {ticker}.</p>
        ) : (
          <div className="flex flex-col mt-2">
            {news.map((n) => (
              <button
                key={n.id}
                onClick={() => onNews?.(n.id)}
                className="group glass-row text-left py-2.5 border-b border-border-base/50 last:border-0 -mx-2 px-2 rounded transition-colors"
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-[7px] font-semibold uppercase border rounded px-1 py-0.5 ${IMPACT_CLS[n.impact] ?? IMPACT_CLS.low}`}>
                    {n.impact}
                  </span>
                  {n.relevant && <span className="text-accent-teal text-[7px] font-semibold">YOURS</span>}
                </div>
                <div className="text-body text-[12px] leading-snug group-hover:text-bright transition-colors">{n.headline}</div>
                <div className="text-muted text-[10px] mt-1">{n.source} · {n.ago}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
