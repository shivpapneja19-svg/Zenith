'use client'

import { useState, useEffect, useCallback } from 'react'
import BrokersStrip from '@/components/BrokersStrip'
import MetricsRow from '@/components/MetricsRow'
import InsightsCard from '@/components/InsightsCard'
import PositionsTable from '@/components/PositionsTable'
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

  // Explorer plan has no portfolio dashboard: their home is Markets
  useEffect(() => {
    if (!loading && user && !isPaid(user)) router.replace('/markets')
  }, [loading, user, router])
  const [hasPositions, setHasPositions] = useState<boolean | null>(null) // null = loading

  const checkPositions = useCallback(async () => {
    try {
      const positions = await fetchPositions()
      setHasPositions(positions.length > 0)
    } catch {
      setHasPositions(false)
    }
  }, [])

  useEffect(() => { checkPositions() }, [checkPositions])

  // Loading
  if (hasPositions === null) {
    return (
      <div className="flex items-center justify-center h-full">
        <span className="text-subtle text-[11px] animate-pulse">Loading portfolio…</span>
      </div>
    )
  }

  // No broker linked yet
  if (!hasPositions) {
    return <OnboardingPrompt onLinked={checkPositions} />
  }

  const firstName = user?.full_name?.split(' ')[0] || null
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

  // Full dashboard
  return (
    <div className="p-[18px] flex flex-col gap-3.5 h-full">
      {/* Greeting */}
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-bright text-[17px] font-bold tracking-tight">
            Hello{firstName ? `, ${firstName}` : ''}.
          </h1>
          <p className="text-muted text-[10px] mt-0.5">{today} · here's where your portfolio stands</p>
        </div>
        <BrokersStrip />
      </div>
      <MetricsRow />
      <InsightsCard />
      <div className="flex gap-3 flex-1 min-h-0">
        <PositionsTable />
        <div className="flex flex-col gap-3 flex-1 min-h-0">
          <SectorDonut />
          <NewsFeed onSelect={setSelectedNews} />
        </div>
      </div>
      <NewsPanel item={selectedNews} onClose={() => setSelectedNews(null)} />
    </div>
  )
}
