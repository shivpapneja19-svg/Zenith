// components/PositionsTable.tsx
import { POSITIONS } from '@/data/mock'

export default function PositionsTable() {
  return (
    <div className="flex-[2] bg-card border border-border-base rounded-xl overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border-base flex items-center justify-between">
        <span className="text-label text-[10px] font-semibold uppercase tracking-[1.5px]">Positions</span>
        <div className="flex items-center gap-2.5">
          <span className="text-subtle text-[9px]">{POSITIONS.length} holdings</span>
          <button className="text-accent-blue text-[9px] hover:text-accent-blue/80 transition-colors">+ Add</button>
        </div>
      </div>

      {/* Column headers */}
      <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr] px-4 py-2 bg-panel border-b border-border-base">
        {['Symbol', 'Shares', 'Value', 'Alloc', 'Day'].map((col) => (
          <span key={col} className="text-subtle text-[9px] uppercase tracking-[1px]">{col}</span>
        ))}
      </div>

      {/* Rows */}
      <div className="overflow-y-auto flex-1">
        {POSITIONS.map((pos) => (
          <div
            key={pos.ticker}
            className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr] px-4 py-2.5 border-b border-[#111827] last:border-0 items-center hover:bg-hover transition-colors cursor-pointer"
          >
            <div>
              <div className="text-bright text-[12px] font-bold">{pos.ticker}</div>
              <div className="text-muted text-[9px] mt-0.5">{pos.company}</div>
            </div>
            <span className="text-label text-[11px]">{pos.shares}</span>
            <span className="text-label text-[11px]">{pos.value}</span>
            <div>
              <span className="text-label text-[11px]">{pos.allocation}%</span>
              <div
                className="h-0.5 rounded-full mt-1"
                style={{ background: pos.color, width: `${pos.allocation}%` }}
              />
            </div>
            <span className={`text-[11px] font-medium ${pos.dayChange >= 0 ? 'text-gain' : 'text-loss'}`}>
              {pos.dayChange >= 0 ? '+' : ''}{pos.dayChange.toFixed(2)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
