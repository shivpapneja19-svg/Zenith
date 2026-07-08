'use client'

import { useEffect, useState } from 'react'
import { fetchBrokers } from '@/app/lib/api'
import BrokerLogo from '@/components/BrokerLogo'
import { useAuth, isPaid } from '@/app/lib/AuthContext'
import { LANDING_URL } from '@/app/lib/config'

type Broker = {
  name: string
  accounts_label: string
  value: string
}

const BROKER_META: Record<string, { color: string; icon: string; description: string }> = {
  'Robinhood':     { color: '#00c805', icon: '🪶', description: 'Commission-free equities & options'      },
  'Interactive Brokers': { color: '#e2a800', icon: '🏦', description: 'Professional-grade trading platform' },
  'TD Ameritrade': { color: '#00a651', icon: '📊', description: 'Advanced tools & thinkorswim platform'   },
  'Fidelity':      { color: '#006699', icon: '💼', description: 'Long-term investing & retirement focus'  },
  'Schwab':        { color: '#006db6', icon: '🔷', description: 'Full-service brokerage & banking'        },
  'E*TRADE':       { color: '#6633cc', icon: '⚡', description: 'Power E*TRADE & options tools'           },
}

const FALLBACK_META = { color: '#94a3b8', icon: '🏛', description: 'Connected brokerage account' }

export default function BrokersPage() {
  const { user } = useAuth()

  const [brokers, setBrokers] = useState<Broker[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchBrokers()
      .then(setBrokers)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  if (user && !isPaid(user)) {
    return (
      <div className="flex items-center justify-center h-full p-8">
        <div className="max-w-md w-full bg-card border border-accent-teal/25 rounded-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-accent-teal/10 border border-accent-teal/30 flex items-center justify-center mx-auto mb-4 text-xl">
            🔗
          </div>
          <h1 className="text-bright text-[15px] font-bold mb-2">Unlock your portfolio dashboard</h1>
          <p className="text-subtle text-[11px] leading-relaxed mb-6">
            Link your real brokerage accounts to see live P&L, AI signals on every
            position, morning briefings, and unlimited alerts. Zenith connects through
            Plaid — read-only, encrypted, and it never sees your login.
          </p>
          <a
            href={`${LANDING_URL}/pricing`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block bg-accent-teal text-page text-[12px] font-bold px-8 py-3 rounded-xl hover:opacity-90 transition-opacity"
          >
            Upgrade to Operator · 7-day free trial
          </a>
          <p className="text-subtle text-[9px] mt-3">
            Supports Fidelity, Schwab, Robinhood, and 12,000+ institutions
          </p>
        </div>
      </div>
    )
  }

  const totalValue = brokers.reduce((acc, b) => {
    const numeric = parseFloat(b.value.replace(/[$,]/g, '')) || 0
    return acc + numeric
  }, 0)

  return (
    <div className="p-[18px] flex flex-col gap-3.5 h-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-bright text-[13px] font-bold tracking-wide">Connected Brokers</h1>
          <p className="text-muted text-[10px] font-sans mt-0.5">
            {brokers.length} {brokers.length === 1 ? 'account' : 'accounts'} · live sync enabled
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-gain animate-pulse" />
          <span className="text-gain text-[9px] font-semibold tracking-widest">SYNCED</span>
        </div>
      </div>

      {/* Total AUM card */}
      {brokers.length > 0 && (
        <div className="bg-card border border-border-base rounded-xl px-5 py-4">
          <span className="text-muted text-[9px] font-semibold uppercase tracking-[1.5px]">Total Portfolio Value</span>
          <div className="font-mono text-[32px] font-bold text-bright mt-1 tracking-tight">
            ${totalValue.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
          </div>
          <div className="flex items-center gap-2 mt-2">
            {brokers.map((b) => {
              const meta = BROKER_META[b.name] ?? FALLBACK_META
              const val = parseFloat(b.value.replace(/[$,]/g, '')) || 0
              const pct = totalValue > 0 ? ((val / totalValue) * 100).toFixed(1) : '0.0'
              return (
                <div key={b.name} className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full" style={{ background: meta.color }} />
                  <span className="text-muted text-[8px]">{b.name} {pct}%</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Broker list */}
      <div className="bg-card border border-border-base rounded-xl overflow-hidden flex flex-col flex-1 min-h-0">
        <div className="px-4 py-2.5 border-b border-border-base flex-shrink-0">
          <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Accounts</span>
        </div>
        <div className="overflow-y-auto flex-1">
          {loading ? (
            <div className="flex items-center justify-center h-full text-muted text-[10px] font-sans">
              Loading brokers…
            </div>
          ) : brokers.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-center px-8">
              <span className="text-3xl">🔌</span>
              <p className="text-label text-[11px] font-sans">No brokers connected</p>
              <p className="text-muted text-[10px] font-sans leading-[1.5]">
                Connect a brokerage account to pull live positions and portfolio data into Zenith.
              </p>
            </div>
          ) : (
            brokers.map((broker) => {
              const meta = BROKER_META[broker.name] ?? FALLBACK_META
              return (
                <div key={broker.name}
                  className="px-5 py-4 border-b border-hover last:border-0 hover:bg-hover transition-colors">
                  <div className="flex items-center gap-4">
                    {/* Institution logo */}
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ background: `${meta.color}18`, border: `1px solid ${meta.color}30` }}>
                      <BrokerLogo name={broker.name} size={26} />
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-bright text-[12px] font-bold">{broker.name}</span>
                        <span className="text-[7px] font-bold uppercase tracking-wide bg-gain/10 border border-gain/25 text-gain rounded px-1.5 py-0.5">
                          CONNECTED
                        </span>
                      </div>
                      <p className="text-muted text-[9px] font-sans mt-0.5">{meta.description}</p>
                      <p className="text-subtle text-[8px] mt-1">{broker.accounts_label}</p>
                    </div>

                    {/* Value */}
                    <div className="text-right flex-shrink-0">
                      <div className="font-mono text-[16px] font-bold text-bright">{broker.value}</div>
                      <div className="text-subtle text-[8px] mt-0.5">portfolio value</div>
                    </div>
                  </div>

                  {/* Allocation bar */}
                  {totalValue > 0 && (
                    <div className="mt-3 ml-14">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-subtle text-[7px]">PORTFOLIO SHARE</span>
                        <span className="text-muted text-[8px] font-mono">
                          {((parseFloat(broker.value.replace(/[$,]/g, '')) / totalValue) * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-1 bg-hover rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-700"
                          style={{
                            background: meta.color,
                            width: `${(parseFloat(broker.value.replace(/[$,]/g, '')) / totalValue) * 100}%`,
                          }} />
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
