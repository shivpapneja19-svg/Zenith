'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth, isPaid } from '@/app/lib/AuthContext'
import ZenithLogo from './ZenithLogo'

type Props = {
  onAIOpen: () => void
}

// Inline outline icons (stroke, 18px) — consistent, no emoji
const Icon = ({ d, fill = false }: { d: string; fill?: boolean }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
    <path d={d} />
  </svg>
)

const NAV = [
  // Dashboard is visible on every plan — free users see the upgrade empty state
  { label: 'Dashboard', href: '/', paidOnly: false, d: 'M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v4H4zM14 13h6v6h-6z' },
  { label: 'Markets', href: '/markets', paidOnly: false, d: 'M4 18l5-6 4 3 7-9' },
  { label: 'News', href: '/news', paidOnly: false, d: 'M4 5h16v14H4zM8 9h8M8 13h8M8 17h5' },
  { label: 'Brokers', href: '/brokers', paidOnly: false, d: 'M3 10h18M6 6l6-3 6 3M6 10v8M18 10v8M10 10v8M14 10v8M4 18h16' },
]

export default function Sidebar({ onAIOpen }: Props) {
  const pathname = usePathname()
  const { user } = useAuth()
  const paid = isPaid(user)

  const linkClass = (active: boolean) =>
    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 ${
      active ? 'glass-glow bg-accent-teal/12 text-accent-teal' : 'text-muted hover:text-body hover:bg-hover'
    }`

  return (
    <nav className="w-[188px] flex-shrink-0 bg-panel/70 border-r border-border-base flex flex-col px-3 py-4">
      {/* Brand */}
      <Link href="/" className="flex items-center gap-2.5 px-2 pb-5">
        <ZenithLogo size={26} />
        <span className="font-mono text-[13px] font-extrabold tracking-[2.5px] text-bright">ZENITH</span>
      </Link>

      {/* Primary nav */}
      <div className="flex flex-col gap-1">
        {NAV.filter((i) => !i.paidOnly || paid).map((item) => (
          <Link key={item.href} href={item.href} className={linkClass(pathname === item.href)}>
            <Icon d={item.d} />
            {item.label}
          </Link>
        ))}
      </div>

      {/* Bottom group */}
      <div className="mt-auto flex flex-col gap-1 pt-3 border-t border-border-base">
        <button onClick={onAIOpen} className={`${linkClass(false)} w-full text-left`}>
          <Icon d="M12 3a7 7 0 0 1 7 7c0 2.5-1.5 4.5-3 6l-1 5H9l-1-5c-1.5-1.5-3-3.5-3-6a7 7 0 0 1 7-7z" />
          AI Analyst
        </button>
        <Link href="/settings" className={linkClass(pathname === '/settings')}>
          <Icon d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" />
          Settings
        </Link>
      </div>
    </nav>
  )
}
