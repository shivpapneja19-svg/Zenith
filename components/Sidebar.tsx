'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth, isPaid } from '@/app/lib/AuthContext'

type Props = {
  onAIOpen: () => void
}

const NAV_ITEMS = [
  { icon: '⊞', tooltip: 'Dashboard',        href: '/',        paidOnly: true },
  { icon: '◈', tooltip: 'Markets',           href: '/markets', paidOnly: false },
  { icon: '◉', tooltip: 'News Feed',         href: '/news',    paidOnly: false },
  { icon: '⊡', tooltip: 'Connected Brokers', href: '/brokers', paidOnly: false },
]

export default function Sidebar({ onAIOpen }: Props) {
  const pathname = usePathname()
  const { user } = useAuth()
  const paid = isPaid(user)

  return (
    <nav className="w-[52px] bg-panel border-r border-border-base flex flex-col items-center py-3.5 gap-1 flex-shrink-0">
      {NAV_ITEMS.filter((i) => !i.paidOnly || paid).map(({ icon, tooltip, href }) => {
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
