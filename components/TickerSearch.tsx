'use client'

import { useEffect, useRef, useState } from 'react'
import StockLogo from './StockLogo'
import { searchSymbols, type SymbolResult } from '@/app/lib/api'

type Props = {
  onSelect: (symbol: string) => void | Promise<void>
  placeholder?: string
}

/**
 * Search-as-you-type ticker finder (stocks + ETFs, all US exchanges).
 * Debounced against the backend's Yahoo-powered search endpoint.
 */
export default function TickerSearch({ onSelect, placeholder = 'Search any stock or ETF…' }: Props) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SymbolResult[]>([])
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  // Debounced search
  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current)
    if (!query.trim()) {
      setResults([])
      setOpen(false)
      return
    }
    setSearching(true)
    debounce.current = setTimeout(async () => {
      const r = await searchSymbols(query)
      setResults(r)
      setOpen(true)
      setSearching(false)
    }, 250)
    return () => { if (debounce.current) clearTimeout(debounce.current) }
  }, [query])

  // Close on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const pick = async (symbol: string) => {
    setQuery('')
    setResults([])
    setOpen(false)
    await onSelect(symbol)
  }

  return (
    <div ref={wrapRef} className="relative flex-1">
      <div className="relative">
        <svg
          width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle pointer-events-none"
        >
          <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
        </svg>
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          onFocus={() => results.length && setOpen(true)}
          placeholder={placeholder}
          className="w-full bg-panel border border-border-base rounded-lg pl-8 pr-8 py-1.5 text-body text-[11px] font-sans placeholder:text-subtle focus:outline-none focus:border-accent-blue transition-colors"
        />
        {searching && (
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3 h-3 border border-subtle border-t-accent-blue rounded-full animate-spin" />
        )}
      </div>

      {open && results.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-card border border-border-hover rounded-xl shadow-2xl z-30 overflow-hidden">
          {results.map(r => (
            <button
              key={r.symbol}
              onClick={() => pick(r.symbol)}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 border-b border-hover last:border-0 hover:bg-hover transition-colors text-left cursor-pointer"
            >
              <StockLogo ticker={r.symbol} size={20} />
              <span className="text-bright text-[11px] font-bold font-mono w-16 flex-shrink-0">{r.symbol}</span>
              <span className="text-muted text-[10px] font-sans truncate flex-1">{r.name}</span>
              <span className="text-subtle text-[8px] flex-shrink-0">{r.exchange}</span>
            </button>
          ))}
        </div>
      )}

      {open && !searching && results.length === 0 && query.trim() && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-card border border-border-base rounded-xl z-30 px-3 py-2.5">
          <span className="text-subtle text-[10px] font-sans">No matches for “{query}”</span>
        </div>
      )}
    </div>
  )
}
