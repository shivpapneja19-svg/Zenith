'use client'

import { useState, useRef, useEffect } from 'react'
import { streamChat, streamBriefing, ApiError } from '@/app/lib/api'
import AgentChart, { splitMessageContent } from '@/components/AgentChart'
import { useAuth, isPaid } from '@/app/lib/AuthContext'
import { LANDING_URL } from '@/app/lib/config'

type Props = {
  open: boolean
  onClose: () => void
}

type AgentId = 'analyst' | 'researcher' | 'valuation' | 'model_builder'

type Message = {
  role: 'user' | 'assistant'
  content: string
  streaming?: boolean
}

const AGENTS: { id: AgentId; label: string; shortLabel: string; tooltip: string; icon: string }[] = [
  { id: 'analyst',       label: 'Portfolio Analyst',  shortLabel: 'Analyst',   tooltip: 'Allocation, risk, rebalancing',         icon: '◈' },
  { id: 'researcher',    label: 'Market Researcher',  shortLabel: 'Research',  tooltip: 'Macro, sectors, market movements',      icon: '◎' },
  { id: 'valuation',     label: 'Valuation Expert',   shortLabel: 'Valuation', tooltip: 'DCF, P/E, comps, fair value',           icon: '◇' },
  { id: 'model_builder', label: 'Model Builder',      shortLabel: 'Models',    tooltip: 'Scenarios, sizing, sensitivity tables', icon: '◆' },
]

const SUGGESTIONS: Record<AgentId, string[]> = {
  analyst:       ['What are my biggest concentration risks?', 'How should I rebalance today?', 'Which positions are dragging returns?'],
  researcher:    ["What's the macro regime right now?", 'Which holdings benefit from rate cuts?', 'Walk me through the tech sector rotation'],
  valuation:     ['Is NVDA overvalued at this price?', 'Run a quick DCF on MSFT', 'Compare AMZN and GOOGL on EV/EBITDA'],
  model_builder: ['Build a bull/base/bear for my portfolio', 'Size my TSLA position using Kelly', 'Model NVDA earnings sensitivity'],
}

// 1 char per 38ms ≈ 26 chars/sec — feels like a fast human typist
const DRIP_INTERVAL_MS = 38
const DRIP_CHARS_PER_TICK = 1

// Shown when the backend plan-gates a request (403) — never blame the network
const PLAN_GATED_MSG =
  "The AI Analyst is part of the **Operator plan**. Your current plan covers markets, news, and watchlists — upgrade to unlock portfolio chat, morning briefings, and the full agent desk."

/** Markdown-lite: **bold** spans inside a line. */
function renderInline(line: string) {
  const parts = line.split(/\*\*(.+?)\*\*/g)
  return parts.map((p, i) =>
    i % 2 === 1 ? <strong key={i} className="text-bright font-semibold">{p}</strong> : p
  )
}

/** Render agent prose: ## headings, **bold**, paragraph gaps. */
function Prose({ text }: { text: string }) {
  return (
    <div className="text-body text-[11px] leading-[1.75] font-sans m-0">
      {text.split('\n').map((line, li) => {
        const h = line.match(/^#{1,4}\s+(.*)/)
        if (h) return <div key={li} className="text-bright text-[11px] font-bold mt-2.5 mb-0.5">{h[1]}</div>
        if (line.trim() === '') return <div key={li} className="h-2" />
        return <div key={li} className="whitespace-pre-wrap">{renderInline(line)}</div>
      })}
    </div>
  )
}

export default function AIPanel({ open, onClose }: Props) {
  const { user } = useAuth()
  const paid = isPaid(user)
  const [activeAgent, setActiveAgent] = useState<AgentId>('analyst')
  const [input, setInput] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)

  const [histories, setHistories] = useState<Record<AgentId, Message[]>>({
    analyst: [], researcher: [], valuation: [], model_builder: [],
  })

  const messagesEndRef  = useRef<HTMLDivElement>(null)
  const inputRef        = useRef<HTMLInputElement>(null)
  const abortRef        = useRef<AbortController | null>(null)

  // Drip state — all refs so the interval closure always sees current values
  const queueRef        = useRef<string>('')       // unrendered chars from stream
  const fetchDoneRef    = useRef(false)            // true once fetch loop ends
  const dripAgentRef    = useRef<AgentId>('analyst')
  const dripIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  // Only the newest stream may append — prevents StrictMode double-runs
  // from interleaving two responses into garbled text
  const genRef          = useRef(0)
  // "Show full reply": bypass the typewriter and render chunks as they land
  const skipDripRef     = useRef(false)
  const [skipped, setSkipped] = useState(false)

  const messages = histories[activeAgent]

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, activeAgent])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open, activeAgent])

  useEffect(() => {
    if (!open) { abortRef.current?.abort(); return }
    // Auto-run morning briefing when panel opens and analyst has no history yet.
    // Free tier never fires it — the panel shows the upgrade pitch instead of
    // burning a request the backend will 403 anyway.
    if (open && paid && histories.analyst.length === 0) {
      runBriefing()
    }
  }, [open, paid])

  function stopDrip() {
    if (dripIntervalRef.current) {
      clearInterval(dripIntervalRef.current)
      dripIntervalRef.current = null
    }
  }

  /**
   * Red stop button: abort the fetch and stop dead — discard anything not yet
   * rendered, and strip a half-streamed ```chart block so no orphaned
   * "Drawing chart…" spinner survives on the finalized message.
   */
  function stopStreaming() {
    abortRef.current?.abort()
    genRef.current++ // supersede the stream loop so late chunks are dropped
    stopDrip()
    queueRef.current = ''
    fetchDoneRef.current = true
    setHistories((prev) => {
      const hist = [...prev[dripAgentRef.current]]
      const last = hist[hist.length - 1]
      if (last?.role === 'assistant') {
        let content = last.content
        const openIdx = content.lastIndexOf('```chart')
        if (openIdx !== -1 && content.indexOf('```', openIdx + 8) === -1) {
          content = content.slice(0, openIdx).trimEnd()
        }
        hist[hist.length - 1] = { ...last, content: content || 'Stopped.', streaming: false }
      }
      return { ...prev, [dripAgentRef.current]: hist }
    })
    setIsStreaming(false)
  }

  function startDrip(agent: AgentId) {
    stopDrip()
    dripAgentRef.current = agent
    dripIntervalRef.current = setInterval(() => {
      // Nothing left to render
      if (queueRef.current.length === 0) {
        // If fetch is also done, we're finished
        if (fetchDoneRef.current) {
          stopDrip()
          setHistories((prev) => {
            const hist = [...prev[dripAgentRef.current]]
            const last = hist[hist.length - 1]
            if (last?.role === 'assistant' && last.streaming) {
              hist[hist.length - 1] = { ...last, streaming: false }
            }
            return { ...prev, [dripAgentRef.current]: hist }
          })
          setIsStreaming(false)
        }
        return
      }

      // Pop chars from queue — all of them when the user asked for the full reply
      const take = skipDripRef.current ? queueRef.current.length : DRIP_CHARS_PER_TICK
      const chars = queueRef.current.slice(0, take)
      queueRef.current = queueRef.current.slice(take)

      setHistories((prev) => {
        const hist = [...prev[dripAgentRef.current]]
        const last = hist[hist.length - 1]
        if (last?.role === 'assistant') {
          hist[hist.length - 1] = { ...last, content: last.content + chars }
        }
        return { ...prev, [dripAgentRef.current]: hist }
      })
    }, DRIP_INTERVAL_MS)
  }

  async function runBriefing() {
    if (isStreaming) return
    const gen = ++genRef.current
    const agent: AgentId = 'analyst'
    stopDrip()
    queueRef.current = ''
    fetchDoneRef.current = false
    skipDripRef.current = false
    setSkipped(false)
    setHistories((prev) => ({
      ...prev,
      [agent]: [{ role: 'assistant', content: '', streaming: true }],
    }))
    setIsStreaming(true)
    startDrip(agent)
    const ac = new AbortController()
    abortRef.current = ac
    try {
      for await (const chunk of streamBriefing(ac.signal)) {
        if (genRef.current !== gen) return // superseded by a newer stream
        queueRef.current += chunk
      }
      fetchDoneRef.current = true
    } catch (err: unknown) {
      stopDrip()
      fetchDoneRef.current = true
      const gated = err instanceof ApiError && err.status === 403
      setHistories((prev) => ({
        ...prev,
        [agent]: [{
          role: 'assistant',
          content: gated ? PLAN_GATED_MSG : "Couldn't load briefing — check your connection.",
          streaming: false,
        }],
      }))
      setIsStreaming(false)
    }
  }

  async function sendMessage(text: string) {
    if (!text.trim() || isStreaming || !paid) return

    const gen = ++genRef.current
    const agent = activeAgent
    const userMsg: Message = { role: 'user', content: text.trim() }
    const updatedHistory = [...histories[agent], userMsg]

    stopDrip()
    queueRef.current = ''
    fetchDoneRef.current = false
    skipDripRef.current = false
    setSkipped(false)

    setHistories((prev) => ({
      ...prev,
      [agent]: [...updatedHistory, { role: 'assistant', content: '', streaming: true }],
    }))
    setInput('')
    setIsStreaming(true)
    startDrip(agent)

    const ac = new AbortController()
    abortRef.current = ac
    try {
      for await (const chunk of streamChat(
        agent,
        updatedHistory.map(({ role, content }) => ({ role, content })),
        ac.signal,
      )) {
        if (genRef.current !== gen) return // superseded
        queueRef.current += chunk
      }
      fetchDoneRef.current = true
    } catch (err: unknown) {
      stopDrip()
      queueRef.current = ''
      fetchDoneRef.current = true

      if (!(err instanceof Error && err.name === 'AbortError')) {
        const gated = err instanceof ApiError && err.status === 403
        setHistories((prev) => {
          const hist = [...prev[agent]]
          const last = hist[hist.length - 1]
          if (last?.role === 'assistant') {
            hist[hist.length - 1] = {
              ...last,
              content: last.content || (gated ? PLAN_GATED_MSG : "Hmm, can't reach the backend — make sure it's running."),
              streaming: false,
            }
          }
          return { ...prev, [agent]: hist }
        })
      }
      setIsStreaming(false)
    }
    // Note: no finally — isStreaming is cleared by the drip when queue empties
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  function clearHistory() {
    stopDrip()
    queueRef.current = ''
    setHistories((prev) => ({ ...prev, [activeAgent]: [] }))
  }

  // Clean up interval on unmount
  useEffect(() => () => stopDrip(), [])

  const agent = AGENTS.find((a) => a.id === activeAgent)!

  return (
    <>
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
            <div className="text-[9px] font-sans text-subtle">
              AI · Live Portfolio Context
            </div>
          </div>
          <div className="ml-auto flex items-center gap-1">
            {messages.length > 0 && (
              <button onClick={clearHistory} title="Clear conversation"
                className="w-6 h-6 rounded-md flex items-center justify-center text-muted hover:bg-hover hover:text-label transition-colors text-[10px]">
                ↺
              </button>
            )}
            <button onClick={onClose} aria-label="Close AI panel"
              className="w-6 h-6 rounded-md flex items-center justify-center text-muted hover:bg-hover hover:text-label transition-colors text-sm">
              ✕
            </button>
          </div>
        </div>

        {/* Agent tabs */}
        <div className="flex border-b border-border-base flex-shrink-0">
          {AGENTS.map((a) => (
            <button key={a.id} onClick={() => setActiveAgent(a.id)} title={a.tooltip}
              className={`flex-1 py-2 text-[8.5px] font-semibold uppercase tracking-[0.8px] transition-colors
                ${activeAgent === a.id ? 'text-accent-blue border-b-2 border-accent-blue bg-hover' : 'text-muted hover:text-label'}`}>
              <span className="mr-1 opacity-60">{a.icon}</span>{a.shortLabel}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
          {!paid && messages.length === 0 && (
            /* Free tier: the agent desk is Operator+ — say so instead of erroring */
            <div className="flex flex-col items-center justify-center h-full gap-3 pb-8 text-center px-4">
              <div className="text-[32px] opacity-10">{agent.icon}</div>
              <div className="text-bright text-[12px] font-semibold">The agent desk is an Operator feature</div>
              <div className="text-muted text-[10.5px] font-sans leading-relaxed max-w-[260px]">
                Your plan includes markets, news, and watchlists. Upgrade to chat with the
                {' '}{agent.label} about your live portfolio and get morning briefings.
              </div>
              <a
                href={`${LANDING_URL}/pricing`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 bg-accent-teal text-page text-[11px] font-bold px-4 py-2 rounded-lg hover:opacity-90 transition-opacity"
              >
                Upgrade to Operator →
              </a>
              <span className="text-subtle text-[9px]">7-day free trial · cancel anytime</span>
            </div>
          )}
          {paid && messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full gap-3 pb-8">
              <div className="text-[32px] opacity-10">{agent.icon}</div>
              <div className="text-muted text-[10px] font-sans text-center leading-relaxed max-w-[240px]">{agent.tooltip}</div>
            </div>
          )}

          {messages.map((msg, i) =>
            msg.role === 'user' ? (
              <div key={i} className="flex justify-end">
                <div className="bg-hover border border-border-base rounded-[10px_10px_3px_10px] px-3 py-2 max-w-[82%] text-body text-[11px] leading-[1.6] font-sans">
                  {msg.content}
                </div>
              </div>
            ) : (
              <div key={i} className="flex gap-2 items-start">
                <div className="w-[22px] h-[22px] rounded-md bg-gradient-to-br from-[#1a3a6b] to-[#172033] border border-[#1e3a5f] flex items-center justify-center text-accent-blue text-[9px] flex-shrink-0 mt-0.5">
                  {agent.icon}
                </div>
                <div className="bg-card border border-border-base rounded-[3px_10px_10px_10px] px-3 py-2.5 flex-1 min-w-0">
                  {msg.streaming && !msg.content ? (
                    /* Thinking dots before first token */
                    <span className="flex gap-[5px] items-center h-[18px]">
                      {[0, 160, 320].map((delay) => (
                        <span key={delay} className="w-[5px] h-[5px] rounded-full bg-muted/50 animate-bounce"
                          style={{ animationDelay: `${delay}ms`, animationDuration: '1s' }} />
                      ))}
                    </span>
                  ) : (
                    <div className="min-w-0">
                      {splitMessageContent(msg.content).map((seg, si) =>
                        seg.kind === 'chart' ? (
                          <AgentChart key={si} spec={seg.spec} />
                        ) : seg.kind === 'pending' ? (
                          // Only a live stream gets the spinner — a finalized
                          // message with an incomplete block renders nothing
                          msg.streaming ? (
                            <div key={si} className="my-2.5 flex items-center gap-2 text-subtle text-[10px]">
                              <span className="w-3 h-3 border border-subtle border-t-accent-teal rounded-full animate-spin" />
                              Drawing chart…
                            </div>
                          ) : null
                        ) : (
                          <Prose key={si} text={seg.text} />
                        )
                      )}
                      {msg.streaming && (
                        <span className="inline-block w-[2px] h-[13px] bg-accent-blue/70 ml-[2px] align-middle rounded-full"
                          style={{ animation: 'cursor-blink 1s step-start infinite' }} />
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Suggestion chips */}
        {paid && messages.length === 0 && (
          <div className="px-3.5 pb-2.5 flex flex-col gap-1.5 flex-shrink-0">
            <span className="text-subtle text-[8px] uppercase tracking-[1px] font-sans">Try asking</span>
            {SUGGESTIONS[activeAgent].map((s) => (
              <button key={s} onClick={() => sendMessage(s)} disabled={isStreaming}
                title={isStreaming ? 'Wait for the current reply to finish' : undefined}
                className="glass-btn border border-border-base rounded-md px-2.5 py-1.5 text-dim text-[10px] font-sans text-left hover:border-border-hover hover:text-label transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-border-base disabled:hover:text-dim">
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Show full reply — bypass the typewriter mid-stream */}
        {isStreaming && !skipped && (
          <div className="flex justify-center pb-1.5 flex-shrink-0">
            <button
              onClick={() => { skipDripRef.current = true; setSkipped(true) }}
              className="glass-btn flex items-center gap-1.5 text-muted hover:text-body text-[9.5px] font-medium border border-border-base hover:border-border-hover rounded-full px-3 py-1 transition-colors"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M13 5l7 7-7 7M4 5l7 7-7 7" />
              </svg>
              Show full reply
            </button>
          </div>
        )}

        {/* Input */}
        <div className="px-3.5 py-3 border-t border-border-base flex gap-2 items-center flex-shrink-0">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isStreaming || !paid}
            placeholder={paid ? `Ask ${agent.shortLabel.toLowerCase()}...` : 'Operator plan required'}
            aria-label={`Ask ${agent.label}`}
            className="flex-1 bg-card border border-border-base rounded-lg px-3 py-2 text-bright text-[11px] font-sans outline-none focus:border-accent-blue placeholder:text-subtle transition-colors disabled:opacity-50"
          />
          <button
            onClick={() => isStreaming ? stopStreaming() : sendMessage(input)}
            disabled={!paid && !isStreaming}
            aria-label={isStreaming ? 'Stop' : 'Send'}
            className={`w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed
              ${isStreaming ? 'bg-loss/80 hover:bg-loss' : 'bg-accent-blue hover:bg-accent-blue/80'}`}>
            {isStreaming ? '■' : '↑'}
          </button>
        </div>
      </aside>

      <style>{`
        @keyframes cursor-blink {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0; }
        }
      `}</style>
    </>
  )
}
