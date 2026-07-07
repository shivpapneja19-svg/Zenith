'use client'

import { useEffect, useState } from 'react'
import { fetchBrokers } from '@/app/lib/api'
import ConnectBrokerButton from './ConnectBrokerButton'
import BrokerLogo from './BrokerLogo'
import { useAuth, isPaid } from '@/app/lib/AuthContext'

type Broker = {
  name: string
  accounts_label: string
  value: string
}

export default function BrokersStrip() {
  const [brokers, setBrokers] = useState<Broker[]>([])
  const { user } = useAuth()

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
          <BrokerLogo name={broker.name} size={24} />
          <div>
            <div className="text-label text-[10px] font-semibold flex items-center gap-1.5">
              {broker.name}
              <span className="w-1.5 h-1.5 rounded-full bg-gain" />
            </div>
            <div className="text-subtle text-[8px]">{broker.accounts_label}</div>
          </div>
          <div className="ml-auto text-bright text-[11px] font-bold">{broker.value}</div>
        </div>
      ))}

      {isPaid(user) && (
        <ConnectBrokerButton onSuccess={() => fetchBrokers().then(setBrokers).catch(console.error)} />
      )}
    </div>
  )
}
