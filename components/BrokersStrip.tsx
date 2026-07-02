'use client'

import { useEffect, useState } from 'react'
import { fetchBrokers } from '@/app/lib/api'
import ConnectBrokerButton from './ConnectBrokerButton'

type Broker = {
  name: string
  accounts_label: string
  value: string
}

export default function BrokersStrip() {
  const [brokers, setBrokers] = useState<Broker[]>([])

  useEffect(() => {
    fetchBrokers().then(setBrokers).catch(console.error)
  }, [])

  return (
    <div className="flex gap-2.5">
      {brokers.map((broker) => (
        <div
          key={broker.name}
          className="flex-1 bg-card border border-border-base rounded-xl px-3.5 py-2.5 flex items-center gap-2.5"
        >
          <span className="w-2 h-2 rounded-full bg-gain flex-shrink-0" />
          <div>
            <div className="text-label text-[10px] font-semibold">{broker.name}</div>
            <div className="text-subtle text-[8px]">{broker.accounts_label}</div>
          </div>
          <div className="ml-auto text-bright text-[11px] font-bold">{broker.value}</div>
        </div>
      ))}

      <ConnectBrokerButton onSuccess={() => fetchBrokers().then(setBrokers).catch(console.error)} />
    </div>
  )
}
