'use client'

import { useState, useEffect, useCallback } from 'react'
import BrokersStrip from '@/components/BrokersStrip'
import MetricsRow from '@/components/MetricsRow'
import MacroContextBanner from '@/components/MacroContextBanner'
import PositionsTable from '@/components/PositionsTable'
import SectorDonut from '@/components/SectorDonut'
import NewsFeed from '@/components/NewsFeed'
import NewsPanel, { type NewsItem } from '@/components/NewsPanel'
import OnboardingPrompt from '@/components/OnboardingPrompt'
import { fetchPositions } from '@/app/lib/api'

export default function DashboardPage() {
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null)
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

  // Full dashboard
  return (
    <div className="p-[18px] flex flex-col gap-3.5 h-full">
      <BrokersStrip />
      <MetricsRow />
      <MacroContextBanner />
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
