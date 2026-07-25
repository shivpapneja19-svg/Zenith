'use client'

import { useCallback, useState } from 'react'
import { usePlaidLink } from 'react-plaid-link'
import { getLinkToken, exchangePlaidToken } from '@/app/lib/auth'

type Props = {
  onSuccess?: () => void
}

export default function ConnectBrokerButton({ onSuccess }: Props) {
  const [linkToken, setLinkToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchLinkToken = async () => {
    setLoading(true)
    setError(null)
    try {
      const token = await getLinkToken()
      setLinkToken(token)
    } catch (e: any) {
      setError(e.message || 'Failed to connect')
      setLoading(false)
    }
  }

  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess: async (publicToken, metadata) => {
      try {
        await exchangePlaidToken(
          publicToken,
          metadata.institution?.institution_id ?? '',
          metadata.institution?.name ?? 'Broker',
        )
        onSuccess?.()
      } catch (e: any) {
        setError(e.message || 'Link failed')
      } finally {
        setLinkToken(null)
        setLoading(false)
      }
    },
    onExit: () => {
      setLinkToken(null)
      setLoading(false)
    },
  })

  // Once we have a token and Plaid is ready, open automatically
  if (linkToken && ready) {
    open()
  }

  return (
    <div className="flex flex-col items-center">
      <button
        onClick={fetchLinkToken}
        disabled={loading}
        className="glass-btn flex-[0.6] min-w-[120px] border border-dashed border-border-base rounded-xl px-3.5 py-2.5 flex items-center justify-center gap-1.5 hover:border-accent-blue hover:bg-accent-blue/5 transition-colors disabled:opacity-50"
      >
        {loading ? (
          <span className="text-subtle text-[10px]">Connecting…</span>
        ) : (
          <>
            <span className="text-subtle text-base leading-none">+</span>
            <span className="text-subtle text-[10px]">Connect Broker</span>
          </>
        )}
      </button>
      {error && (
        <span className="text-loss text-[8px] mt-1">{error}</span>
      )}
    </div>
  )
}
