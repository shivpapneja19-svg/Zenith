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
    <nav className="flex flex-col items-center py-3 pl-2.5 pr-1.5 flex-shrink-0">
      <div className="flex flex-col items-center gap-1.5 bg-panel/80 border border-border-base rounded-2xl py-3 px-1.5 h-full">
        {NAV_ITEMS.filter((i) => !i.paidOnly || paid).map(({ icon, tooltip, href }) => {
          const active = pathname === href
          return (
            <Link
              key={href}
              href={href}
              data-tooltip={tooltip}
              aria-label={tooltip}
              className={`relative w-9 h-9 rounded-xl flex items-center justify-center text-sm transition-all duration-200
                ${active
                  ? 'bg-accent-teal/15 text-accent-teal'
                  : 'text-muted hover:bg-hover hover:text-label'
                }`}
            >
              {active && (
                <span className="absolute -left-[9px] top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full bg-accent-teal" />
              )}
              {icon}
            </Link>
          )
        })}

        <div className="w-6 h-px bg-border-base my-1" />

        <button
          data-tooltip="AI Analyst"
          aria-label="Open AI Analyst panel"
          onClick={onAIOpen}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-sm text-muted hover:bg-accent-teal/10 hover:text-accent-teal transition-all duration-200"
        >
          ⬡
        </button>

        <div className="mt-auto">
          <Link
            href="/settings"
            data-tooltip="Settings"
            aria-label="Settings"
            className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs transition-all duration-200
              ${pathname === '/settings'
                ? 'bg-accent-teal/15 text-accent-teal'
                : 'text-muted hover:bg-hover hover:text-label'
              }`}
          >
            ⚙
          </Link>
        </div>
      </div>
    </nav>
  )
}
