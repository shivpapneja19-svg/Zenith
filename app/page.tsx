// app/page.tsx
'use client'

import { useState } from 'react'
import TopBar from '@/components/TopBar'
import Sidebar from '@/components/Sidebar'
import BrokersStrip from '@/components/BrokersStrip'
import MetricsRow from '@/components/MetricsRow'
import MacroContextBanner from '@/components/MacroContextBanner'
import PositionsTable from '@/components/PositionsTable'
import SectorDonut from '@/components/SectorDonut'
import NewsFeed from '@/components/NewsFeed'
import AIPanel from '@/components/AIPanel'

export default function DashboardPage() {
  const [aiOpen, setAiOpen] = useState(false)

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      <TopBar />

      <div className="flex flex-1 min-h-0">
        <Sidebar onAIOpen={() => setAiOpen(true)} />

        <main className="flex-1 overflow-y-auto p-[18px] flex flex-col gap-3.5">
          <BrokersStrip />
          <MetricsRow />
          <MacroContextBanner />

          <div className="flex gap-3 flex-1 min-h-0">
            <PositionsTable />

            <div className="flex flex-col gap-3 flex-1 min-h-0">
              <SectorDonut />
              <NewsFeed />
            </div>
          </div>
        </main>
      </div>

      <AIPanel open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  )
}
