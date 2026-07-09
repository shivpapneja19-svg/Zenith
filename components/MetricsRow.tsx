'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { fetchMetrics } from '@/app/lib/api'
import AnimatedNumber from './anim/AnimatedNumber'
import FlashValue from './anim/FlashValue'

type Metric = {
  label: string
  value: string
  change: string
  direction: string
}

// Split "$18,549" into prefix ($), number (18549), suffix
function parseValue(v: string) {
  const m = v.match(/^([^\d\-]*)(-?[\d,]*\.?\d+)(.*)$/)
  if (!m) return null
  return { prefix: m[1], num: parseFloat(m[2].replace(/,/g, '')), suffix: m[3] }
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
      {metrics.map((m, i) => {
        const parsed = parseValue(m.value)
        const color =
          m.direction === 'up' ? 'text-gain' : m.direction === 'down' ? 'text-loss' : 'text-bright'
        return (
          <motion.div
            key={m.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="bg-card border border-border-base rounded-xl px-4 py-3.5 flex flex-col gap-1 hover:border-border-hover transition-colors"
          >
            <span className="text-muted text-[9px] font-semibold uppercase tracking-[1.5px]">{m.label}</span>
            <FlashValue value={parsed?.num ?? 0}>
              <span className={`font-mono text-[22px] font-bold tracking-tight leading-none ${color}`}>
                {parsed ? (
                  <>
                    {parsed.prefix}
                    <AnimatedNumber
                      value={parsed.num}
                      format={(n) =>
                        n.toLocaleString('en-US', {
                          minimumFractionDigits: parsed.num % 1 !== 0 ? 2 : 0,
                          maximumFractionDigits: 2,
                        })
                      }
                    />
                    {parsed.suffix}
                  </>
                ) : (
                  m.value
                )}
              </span>
            </FlashValue>
            <span className={`text-[10px] flex items-center gap-1 ${
              m.direction === 'up' ? 'text-gain' : m.direction === 'down' ? 'text-loss' : 'text-muted'}`}>
              {m.direction === 'up' && '▲ '}
              {m.direction === 'down' && '▼ '}
              {m.change}
            </span>
          </motion.div>
        )
      })}
    </div>
  )
}
