// components/BrokersStrip.tsx
import { BROKERS } from '@/data/mock'

export default function BrokersStrip() {
  return (
    <div className="flex gap-2.5">
      {BROKERS.map((broker) => (
        <div
          key={broker.name}
          className="flex-1 bg-card border border-border-base rounded-xl px-3.5 py-2.5 flex items-center gap-2.5"
        >
          <span className="w-2 h-2 rounded-full bg-gain flex-shrink-0" />
          <div>
            <div className="text-label text-[10px] font-semibold">{broker.name}</div>
            <div className="text-subtle text-[8px]">{broker.accounts}</div>
          </div>
          <div className="ml-auto text-bright text-[11px] font-bold">{broker.value}</div>
        </div>
      ))}

      <button className="flex-[0.6] border border-dashed border-border-base rounded-xl px-3.5 py-2.5 flex items-center justify-center gap-1.5 hover:border-border-hover transition-colors">
        <span className="text-subtle text-base leading-none">+</span>
        <span className="text-subtle text-[10px]">Connect Broker</span>
      </button>
    </div>
  )
}
