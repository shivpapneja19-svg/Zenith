// components/Sidebar.tsx
'use client'

type Props = {
  onAIOpen: () => void
}

const NAV_ICONS = [
  { icon: '⊞', tooltip: 'Dashboard',          active: true  },
  { icon: '◈', tooltip: 'Markets',             active: false },
  { icon: '◉', tooltip: 'News Feed',           active: false },
  { icon: '⊡', tooltip: 'Connected Brokers',   active: false },
]

export default function Sidebar({ onAIOpen }: Props) {
  return (
    <nav className="w-[52px] bg-panel border-r border-border-base flex flex-col items-center py-3.5 gap-1 flex-shrink-0">
      {NAV_ICONS.map(({ icon, tooltip, active }) => (
        <button
          key={tooltip}
          data-tooltip={tooltip}
          aria-label={tooltip}
          className={`w-9 h-9 rounded-lg flex items-center justify-center text-sm transition-colors
            ${active
              ? 'bg-hover text-accent-blue'
              : 'text-muted hover:bg-hover hover:text-label'
            }`}
        >
          {icon}
        </button>
      ))}

      <div className="w-6 h-px bg-border-base my-1" />

      <button
        data-tooltip="AI Analyst"
        aria-label="Open AI Analyst panel"
        onClick={onAIOpen}
        className="w-9 h-9 rounded-lg flex items-center justify-center text-sm text-muted hover:bg-hover hover:text-accent-blue transition-colors"
      >
        ⬡
      </button>

      <div className="mt-auto">
        <button
          data-tooltip="Settings"
          aria-label="Settings"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-xs text-muted hover:bg-hover hover:text-label transition-colors"
        >
          ⚙
        </button>
      </div>
    </nav>
  )
}
