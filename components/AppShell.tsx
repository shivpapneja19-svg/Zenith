'use client'

import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import TopBar from '@/components/TopBar'
import Sidebar from '@/components/Sidebar'
import AIPanel from '@/components/AIPanel'
import CommandPalette from '@/components/CommandPalette'
import { useAuth } from '@/app/lib/AuthContext'

const PUBLIC_PATHS = ['/login']

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [aiOpen, setAiOpen] = useState(false)
  const { user, loading } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!loading && !user && !PUBLIC_PATHS.includes(pathname)) {
      router.replace('/login')
    }
  }, [user, loading, pathname, router])

  // Public pages (login) render without the shell
  if (PUBLIC_PATHS.includes(pathname)) {
    return <>{children}</>
  }

  // Still resolving session
  if (loading) {
    return (
      <div className="min-h-screen bg-bg-base flex items-center justify-center">
        <span className="text-subtle text-[11px] animate-pulse">Loading…</span>
      </div>
    )
  }

  // Not logged in — redirect happening, show nothing
  if (!user) return null

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      <TopBar onCommand={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))} />
      <div className="flex flex-1 min-h-0">
        <Sidebar onAIOpen={() => setAiOpen(true)} />
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
      <AIPanel open={aiOpen} onClose={() => setAiOpen(false)} />
      <CommandPalette onOpenAI={() => setAiOpen(true)} />
    </div>
  )
}
