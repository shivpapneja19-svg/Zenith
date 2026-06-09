'use client'

import { useState, useRef, useEffect } from 'react'
import { MARKET_REGIME } from '@/data/mock'

type Props = {
  open: boolean
  onClose: () => void
}

type AgentId = 'analyst' | 'researcher' | 'valuation' | 'model_builder'

type Message = {
  role: 'user' | 'assistant'
  content: string
}

const AGENTS: { id: AgentId; label: string; shortLabel: string; tooltip: string; icon: string }[] = [
  { id: 'analyst',       label: 'Portfolio Analyst',  shortLabel: 'Analyst',   tooltip: 'Allocation, risk, rebalancing',        icon: '◈' },
  { id: 'researcher',    label: 'Market Researcher',  shortLabel: 'Research',  tooltip: 'Macro, sectors, market movements',     icon: '◎' },
  { id: 'valuation',     label: 'Valuation Expert',   shortLabel: 'Valuation', tooltip: 'DCF, P/E, comps, fair value',          icon: '◇' },
  { id: 'model_builder', label: 'Model Builder',      shortLabel: 'Models',    tooltip: 'Scenarios, sizing, sensitivity tables', icon: '◆' },
]

const SUGGESTIONS: Record<AgentId, string[]> = {
  analyst:       ['What are my biggest concentration risks?', 'How should I rebalance today?', 'Which positions are dragging returns?'],
  researcher:    ['What is the current macro regime?', 'Which of my holdings benefit from rate cuts?', 'Explain recent tech sector rotation'],
  valuation:     ['Is NVDA overvalued at current price?', 'Run a DCF on MSFT', 'Compare AMZN vs GOOGL on EV/EBITDA'],
  model_builder: ['Build a bull/base/bear scenario for my portfolio', 'Size my TSLA position using Kelly Criterion', 'Model NVDA earnings sensitivity'],
}

const REGIME_COLOR: Record<string, string> = {
  'risk-on':  'text-gain',
  'risk-off': 'text-loss',
  'neutral':  'text-muted',
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000'

export default function AIPanel({ open, onClose }: Props) {
  const [activeAgent, setActiveAgent] = useState<AgentId>('analyst')
  const [input, setInput] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)

  // Conversation history per agent
  const [histories, setHistories] = useState<Record<AgentId, Message[]>>({
    analyst: [],
    researcher: [],
    valuation: [],
    model_builder: [],
  })

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const messages = histories[activeAgent]

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, activeAgent])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open, activeAgent])

  // Cancel stream on panel close
  useEffect(() => {
    if (!open) abortRef.current?.abort()
  }, [open])

  async function sendMessage(text: string) {
    if (!text.trim() || isStreaming) return

    const userMsg: Message = { role: 'user', content: text.trim() }
    const updatedHistory = [...messages, userMsg]

    setHistories((prev) => ({ ...prev, [activeAgent]: updatedHistory }))
    setInput('')
    setIsStreaming(true)

    // Placeholder assistant message that we'll stream into
    const assistantMsg: Message = { role: 'assistant', content: '' }
    setHistories((prev) => ({
      ...prev,
      [activeAgent]: [...updatedHistory, assistantMsg],
    }))

    const abort = new AbortController()
    abortRef.current = abort

    try {
      const res = await fetch(`${API_BASE}/api/v1/agents/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abort.signal,
        body: JSON.stringify({
          agent_id: activeAgent,
          messages: updatedHistory,
        }),
      })

      if (!res.ok || !res.body) {
        throw new Error(`API error ${res.status}`)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value, { stream: true })

        setHistories((prev) => {
          const hist = [...prev[activeAgent]]
          const last = hist[hist.length - 1]
          if (last?.role === 'assistant') {
            hist[hist.length - 1] = { ...last, content: last.content + chunk }
          }
          return { ...prev, [activeAgent]: hist }
        })
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return
      setHistories((prev) => {
        const hist = [...prev[activeAgent]]
        const last = hist[hist.length - 1]
        if (last?.role === 'assistant') {
          hist[hist.length - 1] = {
            ...last,
            content: last.content || '⚠ Failed to reach Zenith backend. Is it running?',
          }
        }
        return { ...prev, [activeAgent]: hist }
      })
    } finally {
      setIsStreaming(false)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  function clearHistory() {
    setHistories((prev) => ({ ...prev, [activeAgent]: [] }))
  }

  const agent = AGENTS.find((a) => a.id === activeAgent)!

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-black/50 z-40 transition-opacity duration-200
          ${open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      <aside
        className={`fixed top-0 right-0 bottom-0 w-[420px] bg-panel border-l border-border-base z-50
          flex flex-col shadow-[-20px_0_60px_rgba(0,0,0,0.6)]
          transition-transform duration-[250ms] ease-slide
          ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-border-base flex items-center gap-2.5 flex-shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#1a3a6b] to-[#172033] border border-[#1e3a5f] flex items-center justify-center text-accent-blue text-xs">
            {agent.icon}
          </div>
          <div>
            <div className="text-bright text-[11px] font-bold tracking-[0.5px]">{agent.label}</div>
            <div className={`text-[9px] font-sans ${REGIME_COLOR[MARKET_REGIME.sentiment]}`}>
              {MARKET_REGIME.trend.toUpperCase()} · {MARKET_REGIME.volatility.toUpperCase()} VOL · {MARKET_REGIME.sentiment.toUpperCase()}
            </div>
          </div>
          <div className="ml-auto flex items-center gap-1">
            {messages.length > 0 && (
              <button
                onClick={clearHistory}
                title="Clear conversation"
                className="w-6 h-6 rounded-md flex items-center justify-center text-muted hover:bg-hover hover:text-label transition-colors text-[10px]"
              >
                ↺
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close AI panel"
              className="w-6 h-6 rounded-md flex items-center justify-center text-muted hover:bg-hover hover:text-label transition-colors text-sm"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Agent tabs */}
        <div className="flex border-b border-border-base flex-shrink-0">
          {AGENTS.map((a) => (
            <button
              key={a.id}
              onClick={() => setActiveAgent(a.id)}
              title={a.tooltip}
              className={`flex-1 py-2 text-[8.5px] font-semibold uppercase tracking-[0.8px] transition-colors
                ${activeAgent === a.id
                  ? 'text-accent-blue border-b-2 border-accent-blue bg-hover'
                  : 'text-muted hover:text-label'
                }`}
            >
              <span className="mr-1 opacity-60">{a.icon}</span>{a.shortLabel}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-2.5">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full gap-3 pb-8">
              <div className="text-[32px] opacity-10">{agent.icon}</div>
              <div className="text-muted text-[10px] font-sans text-center leading-relaxed max-w-[240px]">
                {agent.tooltip}
              </div>
            </div>
          )}

          {messages.map((msg, i) =>
            msg.role === 'user' ? (
              <div key={i} className="flex justify-end">
                <div className="bg-[#172033] border border-[#1e3a5f] rounded-[10px_10px_3px_10px] px-3 py-2 max-w-[82%] text-body text-[11px] leading-[1.5] font-sans">
                  {msg.content}
                </div>
              </div>
            ) : (
              <div key={i} className="flex gap-2 items-start">
                <div className="w-[22px] h-[22px] rounded-md bg-gradient-to-br from-[#1a3a6b] to-[#172033] border border-[#1e3a5f] flex items-center justify-center text-accent-blue text-[9px] flex-shrink-0 mt-0.5">
                  {agent.icon}
                </div>
                <div className="bg-card border border-border-base rounded-[3px_10px_10px_10px] px-3 py-2.5 text-body text-[11px] leading-[1.6] font-sans whitespace-pre-wrap flex-1 min-w-0">
                  {msg.content}
                  {isStreaming && i === messages.length - 1 && (
                    <span className="inline-block w-[6px] h-[11px] bg-accent-blue ml-0.5 animate-pulse rounded-sm" />
                  )}
                </div>
              </div>
            )
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Suggestion chips — only when no history */}
        {messages.length === 0 && (
          <div className="px-3.5 pb-2.5 flex flex-col gap-1.5 flex-shrink-0">
            <span className="text-subtle text-[8px] uppercase tracking-[1px] font-sans">Try asking</span>
            {SUGGESTIONS[activeAgent].map((s) => (
              <button
                key={s}
                onClick={() => sendMessage(s)}
                className="bg-card border border-border-base rounded-md px-2.5 py-1.5 text-dim text-[10px] font-sans text-left hover:border-border-hover hover:text-label transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Input bar */}
        <div className="px-3.5 py-3 border-t border-border-base flex gap-2 items-center flex-shrink-0">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
            placeholder={`Ask ${agent.shortLabel.toLowerCase()}...`}
            aria-label={`Ask ${agent.label}`}
            className="flex-1 bg-card border border-border-base rounded-lg px-3 py-2 text-bright text-[11px] font-sans outline-none focus:border-accent-blue placeholder:text-subtle transition-colors disabled:opacity-50"
          />
          <button
            onClick={() => isStreaming ? abortRef.current?.abort() : sendMessage(input)}
            aria-label={isStreaming ? 'Stop' : 'Send message'}
            className={`w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs transition-colors
              ${isStreaming
                ? 'bg-loss/80 hover:bg-loss'
                : 'bg-accent-blue hover:bg-accent-blue/80'
              }`}
          >
            {isStreaming ? '■' : '↑'}
          </button>
        </div>
      </aside>
    </>
  )
}
