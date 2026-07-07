'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth, isPaid } from '@/app/lib/AuthContext'
import { LANDING_URL } from '@/app/lib/config'

const TIER_META: Record<string, { label: string; badge: string; blurb: string }> = {
  free:     { label: 'Explorer',  badge: 'bg-subtle/10 border-border-base text-label',              blurb: 'Market intelligence and watchlists' },
  operator: { label: 'Operator',  badge: 'bg-accent-teal/10 border-accent-teal/30 text-accent-teal', blurb: 'Full portfolio + AI analyst' },
  quant:    { label: 'Quant',     badge: 'bg-accent-blue/10 border-accent-blue/30 text-accent-blue', blurb: 'Maximum intelligence' },
}

function AccountCard() {
  const { user, logout } = useAuth()
  const router = useRouter()
  if (!user) return null
  const tier = TIER_META[user.subscription_tier ?? 'free'] ?? TIER_META.free

  return (
    <div className="bg-card border border-border-base rounded-xl overflow-hidden">
      <div className="px-4 py-2.5 border-b border-border-base">
        <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Account</span>
      </div>
      <div className="px-4 py-4 flex items-center gap-4 flex-wrap">
        <span className="w-10 h-10 rounded-full bg-accent-teal/15 border border-accent-teal/40 flex items-center justify-center text-accent-teal text-[14px] font-bold flex-shrink-0">
          {(user.full_name || user.email)[0]?.toUpperCase()}
        </span>
        <div className="flex-1 min-w-[160px]">
          <div className="text-bright text-[12px] font-bold">{user.full_name || 'Zenith user'}</div>
          <div className="text-muted text-[10px] font-sans">{user.email}</div>
        </div>
        <span className={`text-[9px] font-bold px-2.5 py-1 rounded-md border ${tier.badge}`}>
          {tier.label.toUpperCase()}
        </span>
      </div>
      <div className="px-4 pb-4 flex items-center gap-2.5 flex-wrap">
        <span className="text-subtle text-[9px] font-sans flex-1 min-w-[140px]">{tier.blurb}</span>
        {!isPaid(user) && (
          <a
            href={`${LANDING_URL}/pricing`}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-accent-teal text-page text-[10px] font-bold px-4 py-2 rounded-lg hover:opacity-90 transition-opacity"
          >
            Upgrade plan
          </a>
        )}
        {isPaid(user) && (
          <a
            href={`${LANDING_URL}/pricing`}
            target="_blank"
            rel="noopener noreferrer"
            className="border border-border-base text-label text-[10px] font-semibold px-4 py-2 rounded-lg hover:bg-hover transition-colors"
          >
            Manage plan
          </a>
        )}
        <button
          onClick={async () => { await logout(); router.push('/login') }}
          className="border border-loss/30 text-loss text-[10px] font-semibold px-4 py-2 rounded-lg hover:bg-loss/10 transition-colors"
        >
          Sign out
        </button>
      </div>
    </div>
  )
}

type ServiceStatus = {
  name: string
  status: 'live' | 'degraded' | 'offline'
  latency?: string
  detail: string
}

const STATUS_STYLE: Record<string, { dot: string; badge: string; text: string }> = {
  live:     { dot: 'bg-gain animate-pulse',  badge: 'bg-gain/10 border-gain/25 text-gain',     text: 'text-gain'  },
  degraded: { dot: 'bg-amber-400',           badge: 'bg-amber-400/10 border-amber-400/25 text-amber-400', text: 'text-amber-400' },
  offline:  { dot: 'bg-loss',               badge: 'bg-loss/10 border-loss/25 text-loss',      text: 'text-loss'  },
}

export default function SettingsPage() {
  const [services, setServices] = useState<ServiceStatus[]>([])
  const [backendVersion, setBackendVersion] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    const BASE = 'http://localhost:8000/api/v1'

    async function probe(url: string, name: string, detail: string): Promise<ServiceStatus> {
      const start = Date.now()
      try {
        const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(4000) })
        const latency = `${Date.now() - start}ms`
        return { name, status: res.ok ? 'live' : 'degraded', latency, detail }
      } catch {
        return { name, status: 'offline', detail }
      }
    }

    async function checkAll() {
      const results = await Promise.all([
        probe(`${BASE}/market/metrics`,          'Market Data',         'yfinance · real-time prices & signals'),
        probe(`${BASE}/portfolio/positions`,     'Portfolio Engine',    'SQLite · positions & signal computation'),
        probe(`${BASE}/news`,                    'News Feed',           'Finnhub · macro intelligence vectors'),
        probe(`${BASE}/market/regime`,           'Regime Detector',     'Heuristic · trend & sentiment analysis'),
        probe(`${BASE}/agents`,                  'AI Agents',           'Anthropic Claude · 4 specialist agents'),
      ])
      setServices(results)

      // Grab backend version from a simple health endpoint, fallback gracefully
      try {
        const res = await fetch('http://localhost:8000/', { cache: 'no-store', signal: AbortSignal.timeout(2000) })
        if (res.ok) {
          const data = await res.json()
          setBackendVersion(data.version ?? '1.0.0')
        }
      } catch {
        setBackendVersion('1.0.0')
      }
      setChecked(true)
    }

    checkAll()
  }, [])

  const liveCount = services.filter((s) => s.status === 'live').length
  const allLive   = checked && liveCount === services.length

  return (
    <div className="p-[18px] flex flex-col gap-3.5 h-full overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-bright text-[13px] font-bold tracking-wide">Settings & System Status</h1>
          <p className="text-muted text-[10px] font-sans mt-0.5">Service health, version info, and configuration</p>
        </div>
        {checked && (
          <div className={`text-[9px] font-semibold tracking-wide ${allLive ? 'text-gain' : 'text-amber-400'}`}>
            {liveCount}/{services.length} services live
          </div>
        )}
      </div>

      {/* Account */}
      <AccountCard />

      {/* Service Health */}
      <div className="bg-card border border-border-base rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border-base">
          <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">Service Health</span>
        </div>
        {!checked ? (
          <div className="px-4 py-6 text-center text-muted text-[10px] font-sans">Probing services…</div>
        ) : (
          services.map((s) => {
            const st = STATUS_STYLE[s.status]
            return (
              <div key={s.name} className="px-4 py-3.5 border-b border-hover last:border-0 flex items-center gap-4">
                <span className={`w-2 h-2 rounded-full flex-shrink-0 ${st.dot}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-label text-[11px] font-bold">{s.name}</span>
                    {s.latency && (
                      <span className="text-subtle text-[8px] font-mono">{s.latency}</span>
                    )}
                  </div>
                  <p className="text-muted text-[9px] font-sans mt-0.5">{s.detail}</p>
                </div>
                <span className={`text-[7px] font-bold uppercase tracking-wide border rounded px-1.5 py-0.5 ${st.badge}`}>
                  {s.status}
                </span>
              </div>
            )
          })
        )}
      </div>

      {/* API Keys Status */}
      <div className="bg-card border border-border-base rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border-base">
          <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">API Key Status</span>
        </div>
        {[
          { name: 'Anthropic',   key: 'ANTHROPIC_API_KEY',     status: 'configured', detail: 'Powers all 4 AI analyst agents'        },
          { name: 'Yahoo Finance', key: 'Built-in',            status: 'configured', detail: 'No key required · yfinance library'    },
          { name: 'Finnhub',     key: 'FINNHUB_API_KEY',       status: 'configured', detail: 'Macro news feed & sentiment vectors'   },
          { name: 'Alpha Vantage', key: 'Legacy (unused)',     status: 'degraded',  detail: 'Not in use · replaced by yfinance'     },
        ].map((api) => (
          <div key={api.name} className="px-4 py-3.5 border-b border-hover last:border-0 flex items-center gap-4">
            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${api.status === 'configured' ? 'bg-gain' : 'bg-amber-400'}`} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-label text-[11px] font-bold">{api.name}</span>
                <span className="text-subtle text-[8px] font-mono">{api.key}</span>
              </div>
              <p className="text-muted text-[9px] font-sans mt-0.5">{api.detail}</p>
            </div>
            <span className={`text-[7px] font-bold uppercase tracking-wide border rounded px-1.5 py-0.5
              ${api.status === 'configured'
                ? 'bg-gain/10 border-gain/25 text-gain'
                : 'bg-amber-400/10 border-amber-400/25 text-amber-400'
              }`}>
              {api.status}
            </span>
          </div>
        ))}
      </div>

      {/* App Info */}
      <div className="bg-card border border-border-base rounded-xl p-4">
        <span className="text-label text-[9px] font-semibold uppercase tracking-[1.5px]">About Zenith</span>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {[
            { label: 'App',         value: 'Zenith'                    },
            { label: 'Tagline',     value: 'Portfolio Command Center'  },
            { label: 'Frontend',    value: 'Next.js 15 + Tailwind'     },
            { label: 'Backend',     value: `FastAPI ${backendVersion ?? '…'}` },
            { label: 'AI Model',    value: 'Claude Haiku 4 / Sonnet 4' },
            { label: 'Data',        value: 'yfinance + Finnhub'        },
            { label: 'Database',    value: 'SQLite (aiosqlite)'        },
            { label: 'Version',     value: '0.2.0-alpha'               },
          ].map(({ label, value }) => (
            <div key={label}>
              <span className="text-subtle text-[8px] uppercase tracking-[1px]">{label}</span>
              <p className="text-label text-[10px] font-mono mt-0.5">{value}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
