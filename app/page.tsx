'use client'

import { useState, useEffect, useCallback } from 'react'
import InsightsCard from '@/components/InsightsCard'
import NetWorthHero from '@/components/NetWorthHero'
import HoldingsList from '@/components/HoldingsList'
import OnboardingPrompt from '@/components/OnboardingPrompt'
import { fetchPositions, fetchBrokers } from '@/app/lib/api'
import { useAuth, isPaid } from '@/app/lib/AuthContext'
import { getMarketStatus, etDateLine } from '@/app/lib/marketClock'

export default function DashboardPage() {
  const { user, loading } = useAuth()
  const [hasPositions, setHasPositions] = useState<boolean | null>(null)
  const [brokerLinked, setBrokerLinked] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)

  const paid = isPaid(user)

  const checkPositions = useCallback(async () => {
    setLoadFailed(false)
    try {
      const [positions, brokers] = await Promise.all([
        fetchPositions(),
        fetchBrokers().catch(() => []),
      ])
      setBrokerLinked(brokers.length > 0)
      setHasPositions(positions.length > 0)
    } catch {
      // A failed request is NOT the same as an empty portfolio — showing the
      // "connect a broker" prompt to a linked user because the backend hiccuped
      // is a lie. Surface the error and let them retry.
      setLoadFailed(true)
    }
  }, [])

  // Wait for the auth restore before fetching: on a hard reload the access
  // token isn't set yet, so an early request 401s and users with synced
  // holdings would get stuck on the connect-broker empty state.
  useEffect(() => {
    if (!loading && user && paid) checkPositions()
  }, [loading, user, paid, checkPositions])

  // Free plan: the dashboard is visible but shows the upgrade empty state —
  // portfolio features are Operator+, and the prompt says so.
  if (!loading && user && !paid) {
    return <OnboardingPrompt />
  }

  // Fetch failed — distinct from "no positions". Never show the connect-broker
  // prompt on an error: a linked user would be told their portfolio is gone.
  if (loadFailed) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3">
        <span className="text-muted text-[12px]">Couldn&apos;t load your portfolio.</span>
        <button
          onClick={checkPositions}
          className="text-accent-teal border border-accent-teal/40 hover:bg-accent-teal/10 text-[11px] font-semibold px-4 py-1.5 rounded-lg transition-colors"
        >
          Try again
        </button>
      </div>
    )
  }

  if (loading || hasPositions === null) {
    return (
      <div className="flex items-center justify-center h-full">
        <span className="text-subtle text-[11px] animate-pulse">Loading portfolio…</span>
      </div>
    )
  }

  if (!hasPositions) {
    return <OnboardingPrompt onLinked={checkPositions} brokerLinked={brokerLinked} />
  }

  const firstName = user?.full_name?.split(' ')[0] || null
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const market = getMarketStatus()
  const marketLine =
    market.session === 'open' ? `Market is open — ${market.detail}.`
    : market.session === 'pre' ? `Pre-market — the bell rings in ${market.detail.replace('opens in ', '')}.`
    : market.session === 'post' ? 'After-hours trading — prices are settling.'
    : `Market is closed — ${market.detail}.`

  return (
    <div className="overflow-y-auto h-full">
      <div className="max-w-3xl mx-auto px-6 sm:px-8 py-10 flex flex-col gap-9">
        {/* Greeting — anchored in the real trading day */}
        <div>
          <h1 className="text-bright text-[15px] font-medium">
            {greeting}{firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="text-muted text-[11px] mt-1">
            {etDateLine()} · {marketLine}
          </p>
        </div>

        {/* Net worth hero + trend */}
        <NetWorthHero />

        {/* AI insight — the Zenith edge, up front */}
        <InsightsCard />

        {/* Holdings — click any to see its chart, news, and AI take */}
        <HoldingsList />
      </div>
    </div>
  )
}
