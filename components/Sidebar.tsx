'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

type Props = {
  onAIOpen: () => void
}

const NAV_ITEMS = [
  { icon: '⊞', tooltip: 'Dashboard',        href: '/'        },
  { icon: '◈', tooltip: 'Markets',           href: '/markets' },
  { icon: '◉', tooltip: 'News Feed',         href: '/news'    },
  { icon: '⊡', tooltip: 'Connected Brokers', href: '/brokers' },
]

export default function Sidebar({ onAIOpen }: Props) {
  const pathname = usePathname()

  return (
    <nav className="w-[52px] bg-panel border-r border-border-base flex flex-col items-center py-3.5 gap-1 flex-shrink-0">
      {NAV_ITEMS.map(({ icon, tooltip, href }) => {
        const active = pathname === href
        return (
          <Link
            key={href}
            href={href}
            data-tooltip={tooltip}
            aria-label={tooltip}
            className={`w-9 h-9 rounded-lg flex items-center justify-center text-sm transition-colors
              ${active
                ? 'bg-hover text-accent-blue'
                : 'text-muted hover:bg-hover hover:text-label'
              }`}
          >
            {icon}
          </Link>
        )
      })}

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
        <Link
          href="/settings"
          data-tooltip="Settings"
          aria-label="Settings"
          className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs transition-colors
            ${pathname === '/settings'
              ? 'bg-hover text-accent-blue'
              : 'text-muted hover:bg-hover hover:text-label'
            }`}
        >
          ⚙
        </Link>
      </div>
    </nav>
  )
}
