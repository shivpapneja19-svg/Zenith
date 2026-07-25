'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import StockLogo from './StockLogo'
import { searchSymbols, addToWatchlist, type SymbolResult } from '@/app/lib/api'

type Action = {
  id: string
  label: string
  hint?: string
  icon: React.ReactNode
  run: () => void
}

const EASE = [0.22, 1, 0.36, 1] as const

export default function CommandPalette({ onOpenAI }: { onOpenAI?: () => void }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [symbols, setSymbols] = useState<SymbolResult[]>([])
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ⌘K / Ctrl+K to toggle
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // reset on open
  useEffect(() => {
    if (open) {
      setQuery('')
      setSymbols([])
      setActive(0)
      setTimeout(() => inputRef.current?.focus(), 40)
    }
  }, [open])

  // debounced symbol search
  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current)
    if (!query.trim()) { setSymbols([]); return }
    debounce.current = setTimeout(async () => {
      setSymbols(await searchSymbols(query))
    }, 200)
    return () => { if (debounce.current) clearTimeout(debounce.current) }
  }, [query])

  const close = useCallback(() => setOpen(false), [])

  // Static navigation actions, filtered by query
  const navActions: Action[] = [
    { id: 'nav-dash', label: 'Go to Dashboard', hint: 'Portfolio', icon: <Glyph d="M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v4H4zM14 13h6v6h-6z" />, run: () => { router.push('/'); close() } },
    { id: 'nav-markets', label: 'Go to Markets', hint: 'Market pulse', icon: <Glyph d="M4 18l5-6 4 3 7-9" />, run: () => { router.push('/markets'); close() } },
    { id: 'nav-news', label: 'Go to News', hint: 'Macro intelligence', icon: <Glyph d="M4 5h16v14H4zM8 9h8M8 13h8M8 17h5" />, run: () => { router.push('/news'); close() } },
    { id: 'nav-brokers', label: 'Go to Brokers', hint: 'Connected accounts', icon: <Glyph d="M3 10h18M6 6h12v12H6z" />, run: () => { router.push('/brokers'); close() } },
    { id: 'nav-settings', label: 'Account & Settings', hint: 'Plan, sign out', icon: <Glyph d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM3 12h3M18 12h3M12 3v3M12 18v3" />, run: () => { router.push('/settings'); close() } },
    { id: 'ai', label: 'Ask the AI Analyst', hint: 'Chat', icon: <Glyph d="M12 3a7 7 0 0 1 7 7c0 2.5-1.5 4.5-3 6l-1 5H9l-1-5c-1.5-1.5-3-3.5-3-6a7 7 0 0 1 7-7z" />, run: () => { onOpenAI?.(); close() } },
  ]

  const q = query.trim().toLowerCase()
  const filteredNav = q ? navActions.filter((a) => a.label.toLowerCase().includes(q) || a.hint?.toLowerCase().includes(q)) : navActions

  const symbolActions: Action[] = symbols.map((s) => ({
    id: `sym-${s.symbol}`,
    label: s.symbol,
    hint: s.name,
    icon: <StockLogo ticker={s.symbol} size={18} />,
    run: async () => {
      try { await addToWatchlist(s.symbol) } catch {}
      router.push('/markets')
      close()
    },
  }))

  const items = [...symbolActions, ...filteredNav]
  const clampedActive = Math.min(active, Math.max(0, items.length - 1))

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); items[clampedActive]?.run() }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[200] flex items-start justify-center pt-[15vh] px-4"
          onClick={close}
        >
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.22, ease: EASE }}
            onClick={(e) => e.stopPropagation()}
            className="glass-depth relative w-full max-w-lg border border-border-hover rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Search */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border-base">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted">
                <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
              </svg>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setActive(0) }}
                onKeyDown={onInputKey}
                placeholder="Search stocks, jump to a page, or ask the analyst…"
                className="flex-1 bg-transparent text-body text-[13px] placeholder:text-muted focus:outline-none"
              />
              <kbd className="text-subtle text-[9px] font-mono border border-border-base rounded px-1.5 py-0.5">ESC</kbd>
            </div>

            {/* Results */}
            <div className="max-h-[52vh] overflow-y-auto py-1.5">
              {symbolActions.length > 0 && (
                <SectionLabel>Stocks &amp; ETFs — add to watchlist</SectionLabel>
              )}
              {symbolActions.map((a, i) => (
                <Row key={a.id} action={a} activeRow={clampedActive === i} onHover={() => setActive(i)} />
              ))}

              {filteredNav.length > 0 && (
                <SectionLabel>{symbolActions.length ? 'Navigate' : 'Quick actions'}</SectionLabel>
              )}
              {filteredNav.map((a, i) => {
                const idx = symbolActions.length + i
                return <Row key={a.id} action={a} activeRow={clampedActive === idx} onHover={() => setActive(idx)} />
              })}

              {items.length === 0 && (
                <div className="px-4 py-8 text-center text-muted text-[11px]">No results for “{query}”</div>
              )}
            </div>

            <div className="px-4 py-2 border-t border-border-base flex items-center gap-3 text-subtle text-[9px]">
              <span><kbd className="font-mono">↑↓</kbd> navigate</span>
              <span><kbd className="font-mono">↵</kbd> select</span>
              <span className="ml-auto font-mono">⌘K</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="px-4 pt-2 pb-1 text-subtle text-[8px] font-semibold uppercase tracking-[1.5px]">{children}</div>
}

function Row({ action, activeRow, onHover }: { action: Action; activeRow: boolean; onHover: () => void }) {
  return (
    <button
      onMouseEnter={onHover}
      onClick={action.run}
      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
        activeRow ? 'glass-btn bg-hover' : ''
      }`}
    >
      <span className="w-5 h-5 flex items-center justify-center text-accent-teal flex-shrink-0">{action.icon}</span>
      <span className="text-body text-[12px] font-semibold">{action.label}</span>
      {action.hint && <span className="text-muted text-[10px] truncate ml-1">{action.hint}</span>}
      {activeRow && <span className="ml-auto text-subtle text-[9px]">↵</span>}
    </button>
  )
}

function Glyph({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
      <path d={d} />
    </svg>
  )
}
