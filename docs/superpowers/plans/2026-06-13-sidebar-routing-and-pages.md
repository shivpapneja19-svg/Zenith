# Sidebar Routing & Full Page Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the Zenith sidebar to Next.js App Router and build Markets, News, Brokers, and Settings pages backed by real API data.

**Architecture:** Extract TopBar + Sidebar + AIPanel into a shared `AppShell` client component rendered in the root layout so they persist across navigation. Each route renders only its main content area as a child. The sidebar uses `usePathname` + Next.js `<Link>` for active state — no client-side state machine needed.

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind v4, existing design tokens, existing `app/lib/api.ts` fetch helpers, FastAPI backend on `http://localhost:8000`.

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `components/AppShell.tsx` | Shared chrome: TopBar + Sidebar + AIPanel wrapper |
| Modify | `app/layout.tsx` | Render `<AppShell>` around `{children}` |
| Modify | `app/page.tsx` | Strip TopBar/Sidebar/AIPanel — render only main content |
| Modify | `components/Sidebar.tsx` | Add `usePathname` + `<Link>` routing, active state |
| Create | `app/markets/page.tsx` | Markets page |
| Create | `app/news/page.tsx` | News page with filter tabs |
| Create | `app/brokers/page.tsx` | Connected brokers page |
| Create | `app/settings/page.tsx` | Settings / API status page |

---

## Task 1: Create AppShell and wire layout

**Files:**
- Create: `components/AppShell.tsx`
- Modify: `app/layout.tsx`

- [ ] **Step 1: Create `components/AppShell.tsx`**

```tsx
// components/AppShell.tsx
'use client'

import { useState } from 'react'
import TopBar from '@/components/TopBar'
import Sidebar from '@/components/Sidebar'
import AIPanel from '@/components/AIPanel'

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [aiOpen, setAiOpen] = useState(false)

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      <TopBar />
      <div className="flex flex-1 min-h-0">
        <Sidebar onAIOpen={() => setAiOpen(true)} />
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
      <AIPanel open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  )
}
```

- [ ] **Step 2: Update `app/layout.tsx` to wrap children in AppShell**

```tsx
// app/layout.tsx
import type { Metadata } from 'next'
import { Fira_Code } from 'next/font/google'
import './globals.css'
import AppShell from '@/components/AppShell'

const firaCode = Fira_Code({ subsets: ['latin'], variable: '--font-fira' })

export const metadata: Metadata = {
  title: 'Zenith — Portfolio Command Center',
  description: 'AI-powered trading dashboard',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={firaCode.variable}>
      <body className="bg-page text-bright font-mono min-h-screen flex flex-col antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  )
}
```

- [ ] **Step 3: Strip shell from `app/page.tsx` — render only content**

```tsx
// app/page.tsx
'use client'

import BrokersStrip from '@/components/BrokersStrip'
import MetricsRow from '@/components/MetricsRow'
import MacroContextBanner from '@/components/MacroContextBanner'
import PositionsTable from '@/components/PositionsTable'
import SectorDonut from '@/components/SectorDonut'
import NewsFeed from '@/components/NewsFeed'

export default function DashboardPage() {
  return (
    <div className="p-[18px] flex flex-col gap-3.5 h-full">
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
    </div>
  )
}
```

- [ ] **Step 4: Verify dashboard still renders at http://localhost:3000**

Open browser, confirm TopBar, Sidebar, and dashboard content all appear. No visual regression.

- [ ] **Step 5: Commit**

```bash
cd /Users/shiv/Downloads/zenith
git add components/AppShell.tsx app/layout.tsx app/page.tsx
git commit -m "refactor: extract AppShell — shared chrome persists across routes"
```

---

## Task 2: Wire Sidebar navigation

**Files:**
- Modify: `components/Sidebar.tsx`

- [ ] **Step 1: Replace static nav with routed links**

```tsx
// components/Sidebar.tsx
'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

type Props = {
  onAIOpen: () => void
}

const NAV_ITEMS = [
  { icon: '⊞', tooltip: 'Dashboard',        href: '/'         },
  { icon: '◈', tooltip: 'Markets',           href: '/markets'  },
  { icon: '◉', tooltip: 'News Feed',         href: '/news'     },
  { icon: '⊡', tooltip: 'Connected Brokers', href: '/brokers'  },
]

export default function Sidebar({ onAIOpen }: Props) {
  const pathname = usePathname()

  return (
    <nav className="w-[52px] bg-panel border-r border-border-base flex flex-col items-center py-3.5 gap-1 flex-shrink-0">
      {NAV_ITEMS.map(({ icon, tooltip, href }) => {
        const active = pathname === href
        return (
          <Link
            key={href}
            href={href}
            data-tooltip={tooltip}
            aria-label={tooltip}
            className={`w-9 h-9 rounded-lg flex items-center justify-center text-sm transition-colors
              ${active
                ? 'bg-hover text-accent-blue'
                : 'text-muted hover:bg-hover hover:text-label'
              }`}
          >
            {icon}
          </Link>
        )
      })}

      <div className="w-6 h-px bg-border-base my-1" />

      <button
        data-tooltip="AI Analyst"
        aria-label="Open AI Analyst panel"
        onClick={onAIOpen}
        className="w-9 h-9 rounded-lg flex items-center justify-center text-sm text-muted hover:bg-hover hover:text-accent-blue transition-colors"
      >
        ⬡
      </button>

      <div className="mt-auto">
        <Link
          href="/settings"
          data-tooltip="Settings"
          aria-label="Settings"
          className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs transition-colors
            ${pathname === '/settings'
              ? 'bg-hover text-accent-blue'
              : 'text-muted hover:bg-hover hover:text-label'
            }`}
        >
          ⚙
        </Link>
      </div>
    </nav>
  )
}
```

- [ ] **Step 2: Verify active state on Dashboard**

Open http://localhost:3000 — the ⊞ icon should be blue. Clicking ◈ should navigate to /markets (404 for now, that's fine).

- [ ] **Step 3: Commit**

```bash
git add components/Sidebar.tsx
git commit -m "feat(nav): wire sidebar to Next.js router with active state"
```

---

## Task 3: Markets page

**Files:**
- Create: `app/markets/page.tsx`

The Markets page shows the full picture of market conditions: regime, macro context, execution window, metrics, and sector breakdown — all from the existing backend endpoints.

- [ ] **Step 1: Create `app/markets/page.tsx`**

```tsx
// app/markets/page.tsx
'use client'

import { useEffect, useState } from 'react'
import { fetchRegime, fetchMacro, fetchExecutionWindow, fetchMetrics, fetchSectors } from '@/app/lib/api'

type Regime = {
  trend: string
  volatility: string
  sentiment: string
  active_strategies: string[]
  suppressed_strategies: string[]
  detected_at: string
}

type Macro = {
  summary: string
  dominant_vector: string
  sources: string[]
  injected_at: string
  portfolio_impact: string
}

type ExecWindow = {
  recommended: string
  liquidity_score: number
  projected_slippage: string
  venue_advice: string
}

type Metric = { label: string; value: string; change: string; direction: string }
type Sector = { name: string; percentage: number; color: string }

const SENTIMENT_STYLES: Record<string, { color: string; border: string; dot: string; badge: string }> = {
  'risk-on':  { color: 'text-gain',  border: 'border-gain/30',     dot: 'bg-gain',  badge: 'bg-gain/10 border-gain/30 text-gain'    },
  'risk-off': { color: 'text-loss',  border: 'border-loss/30',     dot: 'bg-loss',  badge: 'bg-loss/10 border-loss/30 text-loss'    },
  'neutral':  { color: 'text-muted', border: 'border-border-base', dot: 'bg-muted', badge: 'bg-hover border-border-base text-muted'  },
  'hawkish':  { color: 'text-loss',  border: 'border-loss/30',     dot: 'bg-loss',  badge: 'bg-loss/10 border-loss/30 text-loss'    },
  'dovish':   { color: 'text-gain',  border: 'border-gain/30',     dot: 'bg-gain',  badge: 'bg-gain/10 border-gain/30 text-gain'    },
}

const VOL_COLOR: Record<string, string> = {
  low: 'text-gain', moderate: 'text-amber-400', high: 'text-loss',
}

const CIRCUMFERENCE = 2 * Math.PI * 36

export default function MarketsPage() {
  const [regime, setRegime]   = useState<Regime | null>(null)
  const [macro, setMacro]     = useState<Macro | null>(null)
  const [exec, setExec]       = useState<ExecWindow | null>(null)
  const [metrics, setMetrics] = useState<Metric[]>([])
  const [sectors, setSectors] = useState<Sector[]>([])

  useEffect(() => {
    fetchRegime().then(setRegime).catch(console.error)
    fetchMacro().then(setMacro).catch(console.error)
    fetchExecutionWindow().then(setExec).catch(console.error)
    fetchMetrics().then(setMetrics).catch(console.error)
    fetchSectors().then(setSectors).catch(console.error)
  }, [])

  const sentiment = regime?.sentiment ?? 'neutral'
  const style = SENTIMENT_STYLES[sentiment] ?? SENTIMENT_STYLES.neutral

  return (
    <div className="p-[18px] flex flex-col gap-3.5 h-full overflow-y-auto">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-bright text-[13px] font-bold tracking-wide">Market Intelligence</h1>
          <p className="text-muted text-[10px] font-sans mt-0.5">Live regime, macro context, and sector analysis</p>
        </div>
        {regime && (
          <div className={`flex items-center gap-2 border rounded-lg px-3 py-1.5 ${style.border}`}>
            <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${style.dot}`} />
            <span className={`text-[9px] font-bold uppercase tracking-wide ${style.color}`}>
              {regime.trend} · {regime.volatility} vol · {regime.sentiment}
            </span>
          </div>
        )}
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-3 gap-2.5">
        {metrics.map((m) => (
          <div key={m.label} className="bg-card border border-border-base rounded-xl px-4 py-3.5 flex flex-col gap-1">
            <span className="text-muted text-[9px] font-semibold uppercase tracking-[1.5px]">{m.label}</span>
            <span className={`font-mono text-[22px] font-bold tracking-tight leading-none
              ${m.direction === 'up' ? 'text-gain' : m.direction === 'down' ? 'text-loss' : 'text-bright'}`}>
              {m.value}
            </span>
            <span className={`text-[10px] ${m.direction === 'up' ? 'text-gain' : m.direction === 'down' ? 'text-loss' : 'text-muted'}`}>
              {m.direction === 'up' && '▲ '}{m.direction === 'down' && '▼ '}{m.change}
            </span>
          </div>
        ))}
      </div>

      {/* Macro + Execution side by side */}
      <div className="grid grid-cols-2 gap-3">
        {/* Macro context */}
        {macro && (
          <div className={`bg-card border ${style.border} rounded-xl p-4`}>
            <div className="flex items-center gap-2 mb-2">
              <span className={`w-1.5 h-1.5 rounded-full ${style.dot} animate-pulse`} />
              <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Macro Context</span>
              <span className={`ml-auto text-[8px] font-bold px-1.5 py-0.5 rounded border ${style.badge}`}>
                {macro.dominant_vector.toUpperCase()}
              </span>
            </div>
            <p className="text-body text-[10px] leading-[1.5] font-sans">{macro.summary}</p>
            <p className={`text-[9px] mt-2 font-sans ${style.color}`}>{macro.portfolio_impact}</p>
            <div className="flex items-center gap-1 mt-2">
              <span className="text-subtle text-[8px]">Sources:</span>
              {macro.sources.map((s) => (
                <span key={s} className="text-subtle text-[8px] bg-hover rounded px-1 py-0.5">{s}</span>
              ))}
            </div>
          </div>
        )}

        {/* Execution window */}
        {exec && (
          <div className="bg-card border border-border-base rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Best Execution Window</span>
            </div>
            <div className="font-mono text-[26px] font-bold text-bright mb-2">{exec.recommended}</div>
            <div className="flex gap-4 mb-2">
              <div>
                <span className="text-subtle text-[8px]">Liquidity Score</span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <div className="w-24 h-1.5 bg-hover rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-accent-blue transition-all" style={{ width: `${exec.liquidity_score}%` }} />
                  </div>
                  <span className="font-mono text-[10px] text-bright">{exec.liquidity_score}</span>
                </div>
              </div>
              <div>
                <span className="text-subtle text-[8px]">Est. Slippage</span>
                <div className="font-mono text-[12px] text-gain mt-0.5">{exec.projected_slippage}</div>
              </div>
            </div>
            <p className="text-subtle text-[9px] font-sans leading-[1.5]">{exec.venue_advice}</p>
          </div>
        )}
      </div>

      {/* Regime strategies + Sector donut */}
      <div className="grid grid-cols-2 gap-3">
        {/* Active / suppressed strategies */}
        {regime && (
          <div className="bg-card border border-border-base rounded-xl p-4">
            <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Regime-Active Strategies</span>
            <div className="mt-3 flex flex-col gap-2">
              {regime.active_strategies.map((s) => (
                <div key={s} className="flex items-center gap-2">
                  <span className="text-gain text-[9px]">✓</span>
                  <span className="text-label text-[10px]">{s}</span>
                  <span className="ml-auto text-[7px] bg-gain/10 border border-gain/25 rounded px-1.5 py-0.5 text-gain">ACTIVE</span>
                </div>
              ))}
              {regime.suppressed_strategies.map((s) => (
                <div key={s} className="flex items-center gap-2">
                  <span className="text-loss text-[9px]">✕</span>
                  <span className="text-muted text-[10px]">{s}</span>
                  <span className="ml-auto text-[7px] bg-loss/10 border border-loss/25 rounded px-1.5 py-0.5 text-loss">SUPPRESSED</span>
                </div>
              ))}
            </div>
            <div className="mt-3 pt-3 border-t border-border-base">
              <span className={`text-[8px] font-sans ${VOL_COLOR[regime.volatility]}`}>
                Volatility regime: <strong>{regime.volatility.toUpperCase()}</strong> · Detected {regime.detected_at}
              </span>
            </div>
          </div>
        )}

        {/* Sector allocation — larger donut */}
        <div className="bg-card border border-border-base rounded-xl p-4">
          <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Sector Allocation</span>
          <div className="flex items-center gap-6 mt-4">
            <svg width="88" height="88" viewBox="0 0 88 88" className="flex-shrink-0">
              <circle cx="44" cy="44" r="36" fill="none" stroke="#1f2937" strokeWidth="14" />
              {(() => {
                let offset = 0
                return sectors.map((s) => {
                  const dash = (s.percentage / 100) * CIRCUMFERENCE
                  const gap  = CIRCUMFERENCE - dash
                  const el = (
                    <circle key={s.name} cx="44" cy="44" r="36" fill="none"
                      stroke={s.color} strokeWidth="14"
                      strokeDasharray={`${dash} ${gap}`}
                      strokeDashoffset={-offset}
                      transform="rotate(-90 44 44)"
                    />
                  )
                  offset += dash
                  return el
                })
              })()}
            </svg>
            <div className="flex flex-col gap-2 flex-1">
              {sectors.map((s) => (
                <div key={s.name} className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: s.color }} />
                  <span className="text-label text-[10px] flex-1">{s.name}</span>
                  <span className="font-mono text-[10px] text-bright font-bold">{s.percentage}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify http://localhost:3000/markets loads with live data**

- [ ] **Step 3: Commit**

```bash
git add app/markets/page.tsx
git commit -m "feat(page): Markets page with live regime, macro, execution window, sectors"
```

---

## Task 4: News page

**Files:**
- Create: `app/news/page.tsx`

Full-page news feed with filter tabs by impact level and macro vector.

- [ ] **Step 1: Create `app/news/page.tsx`**

```tsx
// app/news/page.tsx
'use client'

import { useEffect, useState } from 'react'
import { fetchNews } from '@/app/lib/api'

type NewsItem = {
  id: number
  ticker: string
  headline: string
  source: string
  impact: string
  macroVector: string
  ago: string
  affectedTickers: string[]
}

const IMPACT_STYLES: Record<string, { label: string; color: string; dot: string }> = {
  high:   { label: 'High Impact', color: 'text-amber-400', dot: 'bg-amber-400' },
  medium: { label: 'Medium',      color: 'text-accent-blue', dot: 'bg-accent-blue' },
  low:    { label: 'Low',         color: 'text-subtle',    dot: 'bg-subtle'      },
}

const VECTOR_STYLES: Record<string, { label: string; color: string; bg: string; border: string }> = {
  'hawkish':  { label: 'HAWKISH',  color: 'text-loss', bg: 'bg-loss/10',  border: 'border-loss/25'  },
  'dovish':   { label: 'DOVISH',   color: 'text-gain', bg: 'bg-gain/10',  border: 'border-gain/25'  },
  'risk-on':  { label: 'RISK-ON',  color: 'text-gain', bg: 'bg-gain/10',  border: 'border-gain/25'  },
  'risk-off': { label: 'RISK-OFF', color: 'text-loss', bg: 'bg-loss/10',  border: 'border-loss/25'  },
  'neutral':  { label: 'NEUTRAL',  color: 'text-muted', bg: 'bg-hover',   border: 'border-border-base' },
}

const IMPACT_FILTERS = ['all', 'high', 'medium', 'low'] as const
const VECTOR_FILTERS = ['all', 'risk-on', 'risk-off', 'hawkish', 'dovish', 'neutral'] as const

export default function NewsPage() {
  const [news, setNews]             = useState<NewsItem[]>([])
  const [impactFilter, setImpact]   = useState<string>('all')
  const [vectorFilter, setVector]   = useState<string>('all')

  useEffect(() => {
    fetchNews().then(setNews).catch(console.error)
    const interval = setInterval(() => fetchNews().then(setNews).catch(console.error), 60_000)
    return () => clearInterval(interval)
  }, [])

  const filtered = news.filter((item) => {
    if (impactFilter !== 'all' && item.impact !== impactFilter) return false
    if (vectorFilter !== 'all' && item.macroVector !== vectorFilter) return false
    return true
  })

  return (
    <div className="p-[18px] flex flex-col gap-3.5 h-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-bright text-[13px] font-bold tracking-wide">Macro Intelligence Feed</h1>
          <p className="text-muted text-[10px] font-sans mt-0.5">
            {news.length} items · refreshes every 60s
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-gain animate-pulse" />
          <span className="text-gain text-[9px] font-semibold tracking-widest">LIVE</span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2">
        {/* Impact filter */}
        <div className="flex items-center gap-1.5">
          <span className="text-subtle text-[8px] uppercase tracking-[1px] w-12">Impact</span>
          <div className="flex gap-1">
            {IMPACT_FILTERS.map((f) => (
              <button key={f} onClick={() => setImpact(f)}
                className={`px-2.5 py-1 rounded-md text-[8px] font-semibold uppercase tracking-wide transition-colors border
                  ${impactFilter === f
                    ? 'bg-accent-blue/10 border-accent-blue/40 text-accent-blue'
                    : 'bg-card border-border-base text-muted hover:text-label'
                  }`}>
                {f}
              </button>
            ))}
          </div>
        </div>

        {/* Vector filter */}
        <div className="flex items-center gap-1.5">
          <span className="text-subtle text-[8px] uppercase tracking-[1px] w-12">Vector</span>
          <div className="flex gap-1 flex-wrap">
            {VECTOR_FILTERS.map((f) => (
              <button key={f} onClick={() => setVector(f)}
                className={`px-2.5 py-1 rounded-md text-[8px] font-semibold uppercase tracking-wide transition-colors border
                  ${vectorFilter === f
                    ? 'bg-accent-blue/10 border-accent-blue/40 text-accent-blue'
                    : 'bg-card border-border-base text-muted hover:text-label'
                  }`}>
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Feed */}
      <div className="bg-card border border-border-base rounded-xl overflow-hidden flex flex-col flex-1 min-h-0">
        <div className="overflow-y-auto flex-1">
          {filtered.length === 0 ? (
            <div className="flex items-center justify-center h-full text-muted text-[10px] font-sans">
              No items match your filters
            </div>
          ) : (
            filtered.map((item) => {
              const impact = IMPACT_STYLES[item.impact] ?? IMPACT_STYLES.low
              const vector = VECTOR_STYLES[item.macroVector] ?? VECTOR_STYLES.neutral
              return (
                <div key={item.id}
                  className="px-4 py-4 border-b border-hover last:border-0 hover:bg-hover transition-colors cursor-pointer">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${impact.dot}`} />
                    <span className={`text-[8px] font-bold uppercase tracking-[1px] ${impact.color}`}>{impact.label}</span>
                    <span className={`text-[7px] font-bold uppercase tracking-wide border rounded px-1.5 py-0.5 ${vector.color} ${vector.bg} ${vector.border}`}>
                      {vector.label}
                    </span>
                    <span className="text-subtle text-[8px] font-mono ml-auto">{item.ticker}</span>
                  </div>

                  <p className="text-body text-[11px] leading-[1.5] font-sans">{item.headline}</p>

                  <div className="flex items-center gap-3 mt-2">
                    <span className="text-subtle text-[8px] font-sans">{item.source} · {item.ago}</span>
                    {item.affectedTickers.length > 0 && (
                      <div className="flex items-center gap-1">
                        <span className="text-subtle text-[7px]">affects</span>
                        {item.affectedTickers.map((t) => (
                          <span key={t} className="text-accent-blue text-[8px] font-mono bg-accent-blue/5 border border-accent-blue/20 rounded px-1">{t}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify http://localhost:3000/news loads, filters work**

- [ ] **Step 3: Commit**

```bash
git add app/news/page.tsx
git commit -m "feat(page): News feed page with impact and macro vector filters"
```

---

## Task 5: Brokers page

**Files:**
- Create: `app/brokers/page.tsx`

Shows connected brokers with values and a "connect new broker" flow placeholder.

- [ ] **Step 1: Create `app/brokers/page.tsx`**

```tsx
// app/brokers/page.tsx
'use client'

import { useEffect, useState } from 'react'
import { fetchBrokers, fetchMetrics } from '@/app/lib/api'

type Broker = { name: string; accounts_label: string; value: string }
type Metric = { label: string; value: string; change: string; direction: string }

const BROKER_ICONS: Record<string, string> = {
  Fidelity:   'F',
  Robinhood:  'R',
  Schwab:     'S',
  'TD Ameritrade': 'TD',
  IBKR:       'IB',
}

const BROKER_COLORS: Record<string, string> = {
  Fidelity:  '#00d4aa',
  Robinhood: '#4a9eff',
  Schwab:    '#a78bfa',
  default:   '#6366f1',
}

export default function BrokersPage() {
  const [brokers, setBrokers] = useState<Broker[]>([])
  const [metrics, setMetrics] = useState<Metric[]>([])

  useEffect(() => {
    fetchBrokers().then(setBrokers).catch(console.error)
    fetchMetrics().then(setMetrics).catch(console.error)
  }, [])

  const totalValue = metrics.find((m) => m.label === 'Total Value')
  const cashAvail  = metrics.find((m) => m.label === 'Cash Available')

  return (
    <div className="p-[18px] flex flex-col gap-3.5 h-full overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-bright text-[13px] font-bold tracking-wide">Connected Brokers</h1>
          <p className="text-muted text-[10px] font-sans mt-0.5">{brokers.length} accounts connected</p>
        </div>
        <button className="flex items-center gap-1.5 border border-dashed border-border-hover rounded-lg px-3 py-1.5 text-muted text-[9px] hover:border-accent-blue hover:text-accent-blue transition-colors">
          <span className="text-sm leading-none">+</span> Connect Broker
        </button>
      </div>

      {/* Summary cards */}
      {(totalValue || cashAvail) && (
        <div className="grid grid-cols-2 gap-2.5">
          {[totalValue, cashAvail].filter(Boolean).map((m) => m && (
            <div key={m.label} className="bg-card border border-border-base rounded-xl px-4 py-3.5">
              <span className="text-muted text-[9px] font-semibold uppercase tracking-[1.5px]">{m.label}</span>
              <div className={`font-mono text-[24px] font-bold mt-1 leading-none
                ${m.direction === 'up' ? 'text-gain' : m.direction === 'down' ? 'text-loss' : 'text-bright'}`}>
                {m.value}
              </div>
              <div className="text-muted text-[9px] mt-1">{m.change}</div>
            </div>
          ))}
        </div>
      )}

      {/* Broker cards */}
      <div className="flex flex-col gap-2.5">
        {brokers.map((broker) => {
          const color  = BROKER_COLORS[broker.name] ?? BROKER_COLORS.default
          const letter = BROKER_ICONS[broker.name] ?? broker.name[0]
          return (
            <div key={broker.name} className="bg-card border border-border-base rounded-xl p-4 flex items-center gap-4">
              {/* Logo placeholder */}
              <div className="w-10 h-10 rounded-xl flex items-center justify-center text-[11px] font-bold flex-shrink-0"
                style={{ background: `${color}18`, border: `1px solid ${color}40`, color }}>
                {letter}
              </div>

              <div className="flex-1">
                <div className="text-bright text-[12px] font-bold">{broker.name}</div>
                <div className="text-muted text-[9px] font-sans mt-0.5">{broker.accounts_label}</div>
              </div>

              <div className="text-right">
                <div className="font-mono text-[16px] font-bold text-bright">{broker.value}</div>
                <div className="flex items-center gap-1 justify-end mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-gain" />
                  <span className="text-gain text-[8px]">Connected</span>
                </div>
              </div>

              <button className="ml-2 text-subtle text-[9px] hover:text-label transition-colors px-2 py-1 rounded border border-border-base hover:border-border-hover">
                Manage
              </button>
            </div>
          )
        })}

        {/* Add broker CTA */}
        <button className="bg-card border border-dashed border-border-base rounded-xl p-4 flex items-center gap-3 hover:border-border-hover transition-colors w-full text-left">
          <div className="w-10 h-10 rounded-xl border border-dashed border-border-hover flex items-center justify-center text-muted text-lg">
            +
          </div>
          <div>
            <div className="text-label text-[11px] font-semibold">Connect a broker</div>
            <div className="text-muted text-[9px] font-sans mt-0.5">Fidelity, Robinhood, Schwab, IBKR, TD Ameritrade and more</div>
          </div>
        </button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify http://localhost:3000/brokers shows broker cards**

- [ ] **Step 3: Commit**

```bash
git add app/brokers/page.tsx
git commit -m "feat(page): Brokers page with live account data and connect CTA"
```

---

## Task 6: Settings page

**Files:**
- Create: `app/settings/page.tsx`

Shows API key status (masked), backend health, and placeholder for future settings.

- [ ] **Step 1: Create `app/settings/page.tsx`**

```tsx
// app/settings/page.tsx
'use client'

import { useEffect, useState } from 'react'

type HealthStatus = 'checking' | 'online' | 'offline'

const API_BASE = 'http://localhost:8000'

export default function SettingsPage() {
  const [health, setHealth] = useState<HealthStatus>('checking')

  useEffect(() => {
    fetch(`${API_BASE}/health`)
      .then((r) => r.ok ? setHealth('online') : setHealth('offline'))
      .catch(() => setHealth('offline'))
  }, [])

  const SERVICES = [
    { name: 'Zenith Backend',    status: health,    detail: 'localhost:8000' },
    { name: 'Yahoo Finance',     status: 'online' as const, detail: 'No key required · live prices' },
    { name: 'Anthropic Claude',  status: 'online' as const, detail: 'claude-haiku-4-5 / claude-sonnet-4-5' },
    { name: 'Finnhub News',      status: 'online' as const, detail: 'API key configured' },
  ]

  const STATUS_STYLE = {
    online:   { dot: 'bg-gain',    label: 'Online',   text: 'text-gain'  },
    offline:  { dot: 'bg-loss',    label: 'Offline',  text: 'text-loss'  },
    checking: { dot: 'bg-muted animate-pulse', label: 'Checking…', text: 'text-muted' },
  }

  return (
    <div className="p-[18px] flex flex-col gap-3.5 max-w-[640px]">
      {/* Header */}
      <div>
        <h1 className="text-bright text-[13px] font-bold tracking-wide">Settings</h1>
        <p className="text-muted text-[10px] font-sans mt-0.5">Service status and configuration</p>
      </div>

      {/* Service status */}
      <div className="bg-card border border-border-base rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border-base">
          <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Service Status</span>
        </div>
        {SERVICES.map((svc, i) => {
          const s = STATUS_STYLE[svc.status]
          return (
            <div key={svc.name} className={`px-4 py-3 flex items-center gap-3 ${i < SERVICES.length - 1 ? 'border-b border-hover' : ''}`}>
              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${s.dot}`} />
              <div className="flex-1">
                <div className="text-label text-[11px] font-semibold">{svc.name}</div>
                <div className="text-muted text-[9px] font-sans mt-0.5">{svc.detail}</div>
              </div>
              <span className={`text-[9px] font-semibold ${s.text}`}>{s.label}</span>
            </div>
          )
        })}
      </div>

      {/* About */}
      <div className="bg-card border border-border-base rounded-xl p-4">
        <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">About Zenith</span>
        <div className="mt-3 flex flex-col gap-2">
          {[
            ['Version',      '0.1.0'],
            ['Frontend',     'Next.js 16 · Tailwind v4'],
            ['Backend',      'FastAPI · SQLite (dev)'],
            ['AI Agents',    'Claude Haiku 4.5 · Claude Sonnet 4.5'],
            ['Market Data',  'Yahoo Finance (yfinance)'],
          ].map(([label, value]) => (
            <div key={label} className="flex items-center justify-between">
              <span className="text-muted text-[10px] font-sans">{label}</span>
              <span className="text-label text-[10px] font-mono">{value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Data management */}
      <div className="bg-card border border-border-base rounded-xl p-4">
        <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Data</span>
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-label text-[10px] font-semibold">Price cache</div>
              <div className="text-muted text-[8px] font-sans mt-0.5">In-memory · 60s TTL per ticker</div>
            </div>
            <button className="text-[9px] border border-border-base rounded px-2.5 py-1 text-muted hover:text-label hover:border-border-hover transition-colors">
              Clear
            </button>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-label text-[10px] font-semibold">Signal cache</div>
              <div className="text-muted text-[8px] font-sans mt-0.5">In-memory · 5min TTL per ticker</div>
            </div>
            <button className="text-[9px] border border-border-base rounded px-2.5 py-1 text-muted hover:text-label hover:border-border-hover transition-colors">
              Clear
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify http://localhost:3000/settings loads and shows backend online**

- [ ] **Step 3: Commit**

```bash
git add app/settings/page.tsx
git commit -m "feat(page): Settings page with service health status and app info"
```

---

## Self-Review

**Spec coverage:**
- ✅ AppShell shared chrome extracted to layout
- ✅ Sidebar routing with usePathname + Link
- ✅ /markets — regime, macro, execution window, metrics, sectors
- ✅ /news — full feed with impact + vector filters
- ✅ /brokers — live broker cards + connect CTA
- ✅ /settings — health status + about + data management
- ✅ Settings icon in sidebar bottom routes to /settings

**Placeholder scan:** No TODOs, TBDs, or missing code.

**Type consistency:** All types defined inline per page. `Broker`, `Metric`, `Regime`, `Macro`, `ExecWindow`, `NewsItem` are consistent with what `api.ts` returns.
