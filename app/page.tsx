'use client'

import { useState } from 'react'
import BrokersStrip from '@/components/BrokersStrip'
import MetricsRow from '@/components/MetricsRow'
import MacroContextBanner from '@/components/MacroContextBanner'
import PositionsTable from '@/components/PositionsTable'
import SectorDonut from '@/components/SectorDonut'
import NewsFeed from '@/components/NewsFeed'
import NewsPanel, { type NewsItem } from '@/components/NewsPanel'

export default function DashboardPage() {
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null)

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
