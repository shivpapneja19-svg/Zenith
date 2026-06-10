'use client'

import { useEffect, useState } from 'react'
import { fetchMetrics } from '@/app/lib/api'

type Metric = {
  label: string
  value: string
  change: string
  direction: string
}

export default function MetricsRow() {
  const [metrics, setMetrics] = useState<Metric[]>([])

  useEffect(() => {
    fetchMetrics().then(setMetrics).catch(console.error)
    const interval = setInterval(() => {
      fetchMetrics().then(setMetrics).catch(console.error)
    }, 30_000)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="grid grid-cols-4 gap-2.5">
      {metrics.map((m) => (
        <div key={m.label} className="bg-card border border-border-base rounded-xl px-4 py-3.5 flex flex-col gap-1">
          <span className="text-muted text-[9px] font-semibold uppercase tracking-[1.5px]">{m.label}</span>
          <span className={`font-mono text-[22px] font-bold tracking-tight leading-none
            ${m.direction === 'up' ? 'text-gain' : m.direction === 'down' ? 'text-loss' : 'text-bright'}`}>
            {m.value}
          </span>
          <span className={`text-[10px] flex items-center gap-1
            ${m.direction === 'up' ? 'text-gain' : m.direction === 'down' ? 'text-loss' : 'text-muted'}`}>
            {m.direction === 'up' && '▲ '}
            {m.direction === 'down' && '▼ '}
            {m.change}
          </span>
        </div>
      ))}
    </div>
  )
}
