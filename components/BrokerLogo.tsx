'use client'

import { useState } from 'react'

type Props = {
  name: string
  size?: number
  className?: string
}

// Institution name → primary domain, for Clearbit's logo API
const BROKER_DOMAINS: Record<string, string> = {
  'fidelity': 'fidelity.com',
  'charles schwab': 'schwab.com',
  'schwab': 'schwab.com',
  'robinhood': 'robinhood.com',
  'e*trade': 'etrade.com',
  'etrade': 'etrade.com',
  'vanguard': 'vanguard.com',
  'merrill': 'ml.com',
  'merrill lynch': 'ml.com',
  'webull': 'webull.com',
  'td ameritrade': 'tdameritrade.com',
  'interactive brokers': 'interactivebrokers.com',
  'sofi': 'sofi.com',
  'coinbase': 'coinbase.com',
  'public': 'public.com',
  'ally': 'ally.com',
  'ally invest': 'ally.com',
  'chase': 'chase.com',
  'jp morgan': 'jpmorgan.com',
  'wells fargo': 'wellsfargo.com',
  'betterment': 'betterment.com',
  'wealthfront': 'wealthfront.com',
}

function domainFor(name: string): string | null {
  const key = name.trim().toLowerCase()
  if (BROKER_DOMAINS[key]) return BROKER_DOMAINS[key]
  // Partial match: "Fidelity Investments" → fidelity
  for (const [k, v] of Object.entries(BROKER_DOMAINS)) {
    if (key.includes(k)) return v
  }
  return null
}

/**
 * Real institution logo for a linked broker (Google favicon service),
 * falling back to a teal monogram for unknown institutions.
 */
export default function BrokerLogo({ name, size = 26, className = '' }: Props) {
  const [failed, setFailed] = useState(false)
  const domain = domainFor(name)

  if (!domain || failed) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-lg font-bold flex-shrink-0 bg-accent-teal/15 text-accent-teal border border-accent-teal/30 ${className}`}
        style={{ width: size, height: size, fontSize: size * 0.42 }}
      >
        {name[0]?.toUpperCase()}
      </span>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://www.google.com/s2/favicons?domain=${domain}&sz=64`}
      alt={`${name} logo`}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`rounded-lg bg-white/95 object-contain flex-shrink-0 ${className}`}
      style={{ width: size, height: size, padding: Math.max(2, size * 0.12) }}
    />
  )
}
