'use client'

import { useState, useEffect, useCallback } from 'react'
import InsightsCard from '@/components/InsightsCard'
import NetWorthHero from '@/components/NetWorthHero'
import HoldingsList from '@/components/HoldingsList'
import SectorDonut from '@/components/SectorDonut'
import NewsFeed from '@/components/NewsFeed'
import NewsPanel, { type NewsItem } from '@/components/NewsPanel'
import OnboardingPrompt from '@/components/OnboardingPrompt'
import { fetchPositions } from '@/app/lib/api'
import { useAuth, isPaid } from '@/app/lib/AuthContext'
import { useRouter } from 'next/navigation'

export default function DashboardPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null)
  const [hasPositions, setHasPositions] = useState<boolean | null>(null)

  // Explorer plan has no portfolio dashboard: their home is Markets
  useEffect(() => {
    if (!loading && user && !isPaid(user)) router.replace('/markets')
  }, [loading, user, router])

  const checkPositions = useCallback(async () => {
    try {
      const positions = await fetchPositions()
      setHasPositions(positions.length > 0)
    } catch {
      setHasPositions(false)
    }
  }, [])

  useEffect(() => { checkPositions() }, [checkPositions])

  if (hasPositions === null) {
    return (
      <div className="flex items-center justify-center h-full">
        <span className="text-subtle text-[11px] animate-pulse">Loading portfolio…</span>
      </div>
    )
  }

  if (!hasPositions) {
    return <OnboardingPrompt onLinked={checkPositions} />
  }

  const firstName = user?.full_name?.split(' ')[0] || null
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="overflow-y-auto h-full">
      <div className="max-w-3xl mx-auto px-6 sm:px-8 py-10 flex flex-col gap-9">
        {/* Greeting */}
        <div>
          <h1 className="text-bright text-[15px] font-medium">
            {greeting}{firstName ? `, ${firstName}` : ''}
          </h1>
        </div>

        {/* Net worth hero + trend */}
        <NetWorthHero />

        {/* AI insight — the Zenith edge, up front */}
        <InsightsCard />

        {/* Holdings */}
        <HoldingsList />

        {/* Allocation + relevant news */}
        <div className="grid md:grid-cols-2 gap-6">
          <SectorDonut />
          <div className="min-h-0">
            <NewsFeed onSelect={setSelectedNews} />
          </div>
        </div>
      </div>

      <NewsPanel item={selectedNews} onClose={() => setSelectedNews(null)} />
    </div>
  )
}
