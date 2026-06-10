'use client'

import { useEffect, useState } from 'react'
import { fetchSectors } from '@/app/lib/api'

type Sector = {
  name: string
  percentage: number
  color: string
}

const CIRCUMFERENCE = 2 * Math.PI * 28  // ≈ 175.93

export default function SectorDonut() {
  const [sectors, setSectors] = useState<Sector[]>([])

  useEffect(() => {
    fetchSectors().then(setSectors).catch(console.error)
  }, [])

  let offset = 0

  return (
    <div className="bg-card border border-border-base rounded-xl overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-border-base">
        <span className="text-label text-[10px] font-semibold uppercase tracking-[1.5px]">Sector Allocation</span>
      </div>
      <div className="flex items-center gap-3.5 p-4">
        <svg width="72" height="72" viewBox="0 0 72 72" className="flex-shrink-0" role="img">
          <title>Sector allocation donut chart</title>
          {/* Track */}
          <circle cx="36" cy="36" r="28" fill="none" stroke="#1f2937" strokeWidth="12" />
          {/* Segments */}
          {sectors.map((sector) => {
            const dash = (sector.percentage / 100) * CIRCUMFERENCE
            const gap = CIRCUMFERENCE - dash
            const segmentOffset = -offset
            offset += dash
            return (
              <circle
                key={sector.name}
                cx="36" cy="36" r="28"
                fill="none"
                stroke={sector.color}
                strokeWidth="12"
                strokeDasharray={`${dash} ${gap}`}
                strokeDashoffset={segmentOffset}
                transform="rotate(-90 36 36)"
              />
            )
          })}
        </svg>

        <div className="flex flex-col gap-1.5 flex-1">
          {sectors.map((sector) => (
            <div key={sector.name} className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: sector.color }} />
              <span className="text-label text-[9px] flex-1">{sector.name}</span>
              <span className="text-bright text-[9px] font-semibold">{sector.percentage}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
