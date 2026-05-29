'use client'

import { useState } from 'react'
import { AI_MESSAGES, AI_SUGGESTIONS } from '@/data/mock'

type Props = {
  open: boolean
  onClose: () => void
}

export default function AIPanel({ open, onClose }: Props) {
  const [input, setInput] = useState('')

  return (
    <>
      {/* Overlay */}
      <div
        className={`fixed inset-0 bg-black/50 z-40 transition-opacity duration-200
          ${open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      {/* Slide-over panel */}
      <aside
        className={`fixed top-0 right-0 bottom-0 w-[380px] bg-panel border-l border-border-base z-50
          flex flex-col shadow-[−20px_0_60px_rgba(0,0,0,0.6)]
          transition-transform duration-[250ms] ease-slide
          ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-border-base flex items-center gap-2.5 flex-shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#1a3a6b] to-[#172033] border border-[#1e3a5f] flex items-center justify-center text-accent-blue text-xs">
            ⬡
          </div>
          <div>
            <div className="text-bright text-[11px] font-bold tracking-[0.5px]">Zenith AI Analyst</div>
            <div className="text-subtle text-[9px] font-sans">Portfolio Analyst · Market Researcher · Valuation Expert</div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close AI panel"
            className="ml-auto w-6 h-6 rounded-md flex items-center justify-center text-muted hover:bg-hover hover:text-label transition-colors text-sm"
          >
            ✕
          </button>
        </div>

        {/* Message thread */}
        <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-2.5">
          {AI_MESSAGES.map((msg, i) => (
            msg.role === 'user' ? (
              <div key={i} className="flex justify-end">
                <div className="bg-[#172033] border border-[#1e3a5f] rounded-[10px_10px_3px_10px] px-3 py-2 max-w-[80%] text-body text-[11px] leading-[1.5] font-sans">
                  {msg.content}
                </div>
              </div>
            ) : (
              <div key={i} className="flex gap-2 items-start">
                <div className="w-[22px] h-[22px] rounded-md bg-gradient-to-br from-[#1a3a6b] to-[#172033] border border-[#1e3a5f] flex items-center justify-center text-accent-blue text-[9px] flex-shrink-0 mt-0.5">
                  ⬡
                </div>
                <div className="bg-card border border-border-base rounded-[3px_10px_10px_10px] px-3 py-2.5 text-body text-[11px] leading-[1.6] font-sans whitespace-pre-wrap flex-1">
                  {msg.content}
                </div>
              </div>
            )
          ))}
        </div>

        {/* Suggestion chips */}
        <div className="px-3.5 pb-2.5 flex flex-col gap-1.5 flex-shrink-0">
          <span className="text-subtle text-[8px] uppercase tracking-[1px] font-sans">Try asking</span>
          {AI_SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              onClick={() => setInput(s.label)}
              className="bg-card border border-border-base rounded-md px-2.5 py-1.5 text-dim text-[10px] font-sans text-left hover:border-border-hover hover:text-label transition-colors"
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Input bar */}
        <div className="px-3.5 py-3 border-t border-border-base flex gap-2 items-center flex-shrink-0">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your portfolio..."
            aria-label="Ask AI analyst"
            className="flex-1 bg-card border border-border-base rounded-lg px-3 py-2 text-bright text-[11px] font-sans outline-none focus:border-accent-blue placeholder:text-subtle transition-colors"
          />
          <button
            aria-label="Send message"
            className="w-8 h-8 rounded-lg bg-accent-blue hover:bg-accent-blue/80 flex items-center justify-center text-white text-xs transition-colors"
          >
            ↑
          </button>
        </div>
      </aside>
    </>
  )
}
