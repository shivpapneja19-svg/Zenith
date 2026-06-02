// components/TopBar.tsx
import ZenithLogo from '@/components/ZenithLogo'
import { MARKET_REGIME } from '@/data/mock'

const TREND_LABEL = {
  'trending':      'TRENDING',
  'mean-reverting': 'MEAN-REV',
  'choppy':        'CHOPPY',
}

const VOL_COLOR = {
  'low':      'text-gain',
  'moderate': 'text-amber-400',
  'high':     'text-loss',
}

const SENTIMENT_COLOR = {
  'risk-on':  'text-gain',
  'risk-off': 'text-loss',
  'neutral':  'text-muted',
}

export default function TopBar() {
  const regime = MARKET_REGIME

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

      {/* Regime Indicator — 02 */}
      <div className="ml-4 flex items-center gap-1.5 bg-card border border-border-base rounded-lg px-3 py-1.5">
        <span className="text-subtle text-[8px] uppercase tracking-[1px] mr-1">Regime</span>
        <span className="text-bright text-[9px] font-bold tracking-wide">{TREND_LABEL[regime.trend]}</span>
        <span className="text-border-base text-[8px]">·</span>
        <span className={`text-[9px] font-semibold ${VOL_COLOR[regime.volatility]}`}>
          {regime.volatility.toUpperCase()} VOL
        </span>
        <span className="text-border-base text-[8px]">·</span>
        <span className={`text-[9px] font-semibold ${SENTIMENT_COLOR[regime.sentiment]}`}>
          {regime.sentiment.toUpperCase()}
        </span>
        <span className="text-subtle text-[8px] ml-1">since {regime.detectedAt}</span>
      </div>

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
