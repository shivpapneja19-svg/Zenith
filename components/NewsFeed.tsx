// components/NewsFeed.tsx
import { NEWS } from '@/data/mock'

const IMPACT_STYLES = {
  high:   { label: '⚡ High Impact', color: 'text-amber-400' },
  medium: { label: '◆ Medium',       color: 'text-accent-blue' },
  low:    { label: '· Low',           color: 'text-subtle'      },
} as const

export default function NewsFeed() {
  return (
    <div className="bg-card border border-border-base rounded-xl overflow-hidden flex flex-col flex-[1.2]">
      <div className="px-4 py-3 border-b border-border-base flex items-center justify-between">
        <span className="text-label text-[10px] font-semibold uppercase tracking-[1.5px]">Market Intelligence</span>
        <button className="text-accent-blue text-[9px] hover:text-accent-blue/80 transition-colors">View all</button>
      </div>

      {NEWS.map((item, i) => {
        const style = IMPACT_STYLES[item.impact]
        return (
          <div
            key={i}
            className="px-4 py-2.5 border-b border-[#111827] last:border-0 hover:bg-hover transition-colors cursor-pointer"
          >
            <div className={`text-[8px] font-bold uppercase tracking-[1px] mb-0.5 ${style.color}`}>
              {style.label} · {item.ticker}
            </div>
            <div className="text-[#e5e7eb] text-[10px] leading-[1.4] font-sans">{item.headline}</div>
            <div className="text-subtle text-[8px] mt-0.5 font-sans">{item.source} · {item.ago}</div>
          </div>
        )
      })}
    </div>
  )
}
