'use client'

import { useRouter } from 'next/navigation'
import ConnectBrokerButton from './ConnectBrokerButton'
import ZenithLogo from './ZenithLogo'

const FEATURES = [
  { icon: '⚡', label: 'Live portfolio tracking', sub: 'Real-time prices across all your brokers' },
  { icon: '🧠', label: 'AI signal engine', sub: 'Buy/sell/hold signals with explainable reasoning' },
  { icon: '📰', label: 'Macro intelligence', sub: 'News classified by impact on your specific holdings' },
  { icon: '🤖', label: 'AI agents', sub: 'Portfolio Analyst, Market Researcher, Valuation Expert' },
]

export default function OnboardingPrompt({ onLinked }: { onLinked: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full p-8 gap-8">
      {/* Header */}
      <div className="text-center">
        <div className="flex items-center gap-2.5 justify-center mb-3">
          <ZenithLogo size={24} />
          <span className="text-bright font-semibold text-base tracking-wide">ZENITH</span>
        </div>
        <h1 className="text-bright text-xl font-bold mb-1.5">Welcome to your command center</h1>
        <p className="text-subtle text-[11px] max-w-sm leading-relaxed">
          Connect a broker to pull in your real holdings. Zenith never stores your login credentials —
          authentication happens through Plaid's secure widget.
        </p>
      </div>

      {/* Feature list */}
      <div className="grid grid-cols-2 gap-3 w-full max-w-md">
        {FEATURES.map(f => (
          <div key={f.label} className="bg-card border border-border-base rounded-xl px-4 py-3 flex gap-3 items-start">
            <span className="text-base mt-0.5">{f.icon}</span>
            <div>
              <div className="text-body text-[11px] font-semibold">{f.label}</div>
              <div className="text-subtle text-[9px] mt-0.5 leading-relaxed">{f.sub}</div>
            </div>
          </div>
        ))}
      </div>

      {/* CTA */}
      <div className="flex flex-col items-center gap-2">
        <ConnectBrokerButton onSuccess={onLinked} />
        <p className="text-subtle text-[8px]">
          Supports Fidelity, Schwab, Robinhood, TD Ameritrade, and 12,000+ institutions
        </p>
      </div>
    </div>
  )
}
