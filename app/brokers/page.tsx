'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { fetchBrokers } from '@/app/lib/api'
import BrokerLogo from '@/components/BrokerLogo'
import ConnectBrokerButton from '@/components/ConnectBrokerButton'
import { useAuth, isPaid } from '@/app/lib/AuthContext'
import { LANDING_URL } from '@/app/lib/config'

type Broker = {
  name: string
  accounts_label: string
  value: string
}

const EASE = [0.22, 1, 0.36, 1] as const

export default function BrokersPage() {
  const { user } = useAuth()
  const [brokers, setBrokers] = useState<Broker[]>([])
  const [loading, setLoading] = useState(true)

  const load = () => fetchBrokers().then(setBrokers).catch(console.error).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  // Free tier — upgrade pitch
  if (user && !isPaid(user)) {
    return (
      <div className="flex items-center justify-center h-full p-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}
          className="max-w-md w-full text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-accent-teal/10 border border-accent-teal/30 flex items-center justify-center mx-auto mb-5">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent-teal)" strokeWidth="1.8" strokeLinecap="round"><path d="M9 17H7A5 5 0 0 1 7 7h2M15 7h2a5 5 0 0 1 0 10h-2M8 12h8" /></svg>
          </div>
          <h1 className="text-bright text-[18px] font-semibold mb-2.5">Unlock your portfolio dashboard</h1>
          <p className="text-muted text-[13px] leading-relaxed mb-6">
            Link your real brokerage accounts to see live P&amp;L, AI signals on every position,
            morning briefings, and unlimited alerts. Zenith connects through Plaid — read-only,
            encrypted, and it never sees your login.
          </p>
          <a
            href={`${LANDING_URL}/pricing`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block bg-accent-teal text-page text-[13px] font-semibold px-8 py-3 rounded-xl hover:opacity-90 transition-opacity"
          >
            Upgrade to Operator · 7-day free trial
          </a>
          <p className="text-subtle text-[10px] mt-3.5">Supports Fidelity, Schwab, Robinhood, and 12,000+ institutions</p>
        </motion.div>
      </div>
    )
  }

  const totalValue = brokers.reduce((acc, b) => acc + (parseFloat(b.value.replace(/[$,]/g, '')) || 0), 0)

  return (
    <div className="overflow-y-auto h-full">
      <div className="max-w-3xl mx-auto px-6 sm:px-8 py-10 flex flex-col gap-9">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-bright text-[18px] font-semibold">Connected accounts</h1>
            <p className="text-muted text-[12px] mt-1">
              {brokers.length} {brokers.length === 1 ? 'account' : 'accounts'} linked · read-only via Plaid
            </p>
          </div>
          {brokers.length > 0 && (
            <span className="flex items-center gap-1.5 text-gain text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-gain animate-pulse" /> Synced
            </span>
          )}
        </div>

        {/* Total value hero */}
        {brokers.length > 0 && (
          <div>
            <div className="text-label text-[12px] mb-1.5">Total linked value</div>
            <div className="font-mono text-[clamp(2.2rem,5vw,3rem)] font-bold tracking-[-0.02em] text-bright leading-none">
              ${totalValue.toLocaleString('en-US', { maximumFractionDigits: 0 })}
            </div>
          </div>
        )}

        {/* Accounts list */}
        <div className="flex flex-col">
          {loading ? (
            <p className="text-subtle text-[12px] py-6">Loading accounts…</p>
          ) : brokers.length === 0 ? (
            <div className="text-center py-4">
              <p className="text-label text-[13px] mb-1.5">No accounts linked yet</p>
              <p className="text-muted text-[12px] leading-relaxed max-w-sm mx-auto mb-5">
                Connect a brokerage to pull your live holdings, P&amp;L, and AI signals into Zenith.
              </p>
              <div className="flex justify-center">
                <ConnectBrokerButton onSuccess={load} />
              </div>
            </div>
          ) : (
            <>
              {brokers.map((b, i) => {
                const val = parseFloat(b.value.replace(/[$,]/g, '')) || 0
                const pct = totalValue > 0 ? (val / totalValue) * 100 : 0
                return (
                  <motion.div
                    key={b.name}
                    initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05, duration: 0.35, ease: EASE }}
                    className="glass-row flex items-center gap-4 py-4 border-b border-border-base/60 -mx-2 px-2 rounded-xl"
                  >
                    <div className="glass-btn w-11 h-11 rounded-2xl border border-border-base flex items-center justify-center flex-shrink-0">
                      <BrokerLogo name={b.name} size={26} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-bright text-[14px] font-medium">{b.name}</span>
                        <span className="text-[8px] font-semibold uppercase tracking-wide bg-gain/10 border border-gain/25 text-gain rounded px-1.5 py-0.5">Connected</span>
                      </div>
                      <p className="text-muted text-[11px] mt-0.5">{b.accounts_label} · {pct.toFixed(0)}% of linked value</p>
                    </div>
                    <span className="font-mono text-[15px] font-semibold text-bright tabular-nums">{b.value}</span>
                  </motion.div>
                )
              })}

              {/* Add another */}
              <div className="pt-5">
                <ConnectBrokerButton onSuccess={load} />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
