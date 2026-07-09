'use client'

import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { fetchSectors } from '@/app/lib/api'

type Sector = {
  name: string
  percentage: number
  color: string
}

const R = 30
const CIRCUMFERENCE = 2 * Math.PI * R

export default function SectorDonut({ compact = false }: { compact?: boolean }) {
  const [sectors, setSectors] = useState<Sector[]>([])
  const reduced = useReducedMotion()

  useEffect(() => {
    fetchSectors().then(setSectors).catch(console.error)
  }, [])

  let offset = 0

  return (
    <div>
      <div className="text-label text-[12px] mb-3">Allocation</div>
      <div className="flex items-center gap-5">
        <svg width="84" height="84" viewBox="0 0 84 84" className="flex-shrink-0 -rotate-90" role="img">
          <title>Sector allocation</title>
          <circle cx="42" cy="42" r={R} fill="none" stroke="var(--color-border-base)" strokeWidth="11" />
          {sectors.map((sector, i) => {
            const dash = (sector.percentage / 100) * CIRCUMFERENCE
            const segmentOffset = offset
            offset += dash
            return (
              <motion.circle
                key={sector.name}
                cx="42" cy="42" r={R}
                fill="none"
                stroke={sector.color}
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${CIRCUMFERENCE - dash}`}
                initial={reduced ? undefined : { strokeDashoffset: -CIRCUMFERENCE }}
                animate={{ strokeDashoffset: -segmentOffset }}
                transition={{ delay: 0.15 + i * 0.12, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              />
            )
          })}
        </svg>

        <div className="flex flex-col gap-2 flex-1">
          {sectors.map((sector, i) => (
            <motion.div
              key={sector.name}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.3 + i * 0.08 }}
              className="flex items-center gap-2"
            >
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: sector.color }} />
              <span className="text-body text-[12px] flex-1">{sector.name}</span>
              <span className="text-bright text-[12px] font-semibold tabular-nums">{sector.percentage}%</span>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}
