// components/TopBar.tsx
import ZenithLogo from '@/components/ZenithLogo'

export default function TopBar() {
  return (
    <header className="bg-page border-b border-border-base flex items-center gap-3 px-4 py-2.5 flex-shrink-0">
      <div className="flex items-center gap-2.5">
        <ZenithLogo size={28} />
        <div className="font-mono text-[13px] font-extrabold tracking-[3px]">
          <span className="text-accent-teal">ZEN</span>
          <span className="text-accent-blue">ITH</span>
        </div>
      </div>
      <span className="text-subtle text-[10px]">Portfolio Command Center</span>
      <div className="ml-auto flex items-center gap-2">
        <div className="flex items-center gap-1.5 bg-gain/10 border border-gain/25 rounded-full px-2.5 py-0.5">
          <span className="w-1.5 h-1.5 rounded-full bg-gain animate-pulse" />
          <span className="text-gain text-[9px] font-semibold tracking-widest">LIVE</span>
        </div>
        <span className="text-muted text-[9px]">NYSE OPEN · 14:32 ET</span>
      </div>
    </header>
  )
}
