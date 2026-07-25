'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import StockLogo from './StockLogo'
import { useAuth, isPaid } from '@/app/lib/AuthContext'
import { LANDING_URL } from '@/app/lib/config'

const EASE = [0.22, 1, 0.36, 1] as const

// Sample portfolio behind the overlay — obviously illustrative, never real
const SAMPLE = [
  { ticker: 'AAPL', company: 'Apple Inc.', value: '$24,743', pct: '+0.9%' },
  { ticker: 'NVDA', company: 'NVIDIA Corp.', value: '$31,622', pct: '+2.1%' },
  { ticker: 'MSFT', company: 'Microsoft Corp.', value: '$18,844', pct: '+0.3%' },
]

const TREND = 'M0 70 L60 62 L120 66 L180 48 L240 55 L300 38 L360 44 L420 28 L480 34 L540 20 L640 10'

function GhostDashboard({ reduced }: { reduced: boolean }) {
  return (
    <div className="opacity-35 pointer-events-none select-none" aria-hidden="true">
      <div className="text-label text-[11px] uppercase tracking-[1.2px]">Net worth</div>
      <div className="font-mono text-bright text-[40px] font-bold tracking-[-0.02em] mt-1">$128,406</div>
      <div className="text-gain text-[12px] font-mono mt-1.5">▲ $2,148 (1.7%) this month</div>
      <svg viewBox="0 0 640 90" preserveAspectRatio="none" className="w-full h-[90px] mt-4">
        <defs>
          <clipPath id="ghost-reveal">
            <motion.rect x="0" y="0" height="90"
              initial={reduced ? { width: 640 } : { width: 0 }}
              animate={{ width: 640 }}
              transition={{ duration: 2, ease: 'easeOut', delay: 0.3 }} />
          </clipPath>
        </defs>
        <g clipPath="url(#ghost-reveal)">
          <path d={`${TREND} L640 90 L0 90 Z`} fill="var(--color-gain)" opacity="0.06" />
          <path d={TREND} stroke="var(--color-gain)" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      </svg>
      <div className="mt-4">
        {SAMPLE.map((h) => (
          <div key={h.ticker} className="flex items-center gap-3 py-2.5 border-b border-border-base last:border-0 text-[12px]">
            <StockLogo ticker={h.ticker} size={26} />
            <span className="text-bright font-semibold font-mono">{h.ticker}</span>
            <span className="text-muted">{h.company}</span>
            <span className="ml-auto text-bright font-mono">{h.value}</span>
            <span className="text-gain font-mono text-[11px]">{h.pct}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

type Step = {
  state: 'done' | 'now' | 'later'
  title: string
  desc?: string
  chips?: string[]
}

function RunwayStep({ step, index }: { step: Step; index: number }) {
  const bullet =
    step.state === 'done' ? (
      <span className="w-[22px] h-[22px] rounded-full bg-gain/10 border border-gain/40 text-gain text-[10px] flex items-center justify-center flex-shrink-0 mt-0.5">✓</span>
    ) : step.state === 'now' ? (
      <span className="w-[22px] h-[22px] rounded-full bg-accent-teal/10 border border-accent-teal/50 text-accent-teal text-[10px] font-mono flex items-center justify-center flex-shrink-0 mt-0.5 shadow-[0_0_0_4px_rgba(45,212,191,0.07)]">{index + 1}</span>
    ) : (
      <span className="w-[22px] h-[22px] rounded-full border border-border-base text-subtle text-[10px] font-mono flex items-center justify-center flex-shrink-0 mt-0.5">{index + 1}</span>
    )
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.35 + index * 0.15, duration: 0.45, ease: EASE }}
      className="flex gap-3.5 py-2.5 border-b border-border-base last:border-0 text-left"
    >
      {bullet}
      <div className="min-w-0">
        <div className={`text-[12px] font-semibold ${step.state === 'later' ? 'text-muted' : 'text-bright'}`}>{step.title}</div>
        {step.desc && <div className="text-muted text-[10.5px] mt-1 leading-relaxed">{step.desc}</div>}
        {step.chips && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {step.chips.map((c) => (
              <span key={c} className="text-[9.5px] text-muted border border-border-base rounded-full px-2.5 py-0.5">{c}</span>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  )
}

/**
 * Dashboard empty state: the real dashboard rendered as a dimmed sample
 * ("ghost portfolio") with a runway checklist floating over it.
 * Paid users are routed to Brokers to link; free users see the upgrade path.
 * brokerLinked = a broker is connected but no holdings have synced yet.
 */
export default function OnboardingPrompt({
  onLinked,
  brokerLinked = false,
}: {
  onLinked?: () => void
  brokerLinked?: boolean
}) {
  const reduced = useReducedMotion() ?? false
  const router = useRouter()
  const { user } = useAuth()
  const paid = isPaid(user)
  const linked = paid && brokerLinked

  const steps: Step[] = [
    { state: 'done', title: 'Create your Zenith account' },
    !paid
      ? {
          state: 'now',
          title: 'Upgrade to Operator',
          desc: 'Broker linking is part of the Operator plan. 7-day free trial — then link any of 12,000+ institutions, read-only via Plaid.',
        }
      : linked
        ? { state: 'done', title: 'Link your brokerage' }
        : {
            state: 'now',
            title: 'Link your brokerage',
            desc: 'Secured by Plaid · read-only · credentials never stored',
            chips: ['Robinhood', 'Fidelity', 'Schwab', '+ 12,000 more'],
          },
    linked
      ? {
          state: 'now',
          title: 'Sync your holdings',
          desc: "Your broker is connected but no chartable holdings have come through yet. Hit Sync on the Brokers page — note that cash, options, and bonds don't import.",
        }
      : {
          state: 'later',
          title: 'Get your first AI briefing',
          desc: 'Trend, concentration risks, and a daily read — automatically.',
        },
  ]

  return (
    <div className="relative h-full overflow-hidden">
      {/* Ghost dashboard behind */}
      <div className="max-w-3xl mx-auto px-6 sm:px-8 py-10">
        <span className="absolute top-5 right-6 font-mono text-[9px] tracking-[1.5px] text-subtle border border-border-base rounded-md px-2 py-1">
          SAMPLE DATA
        </span>
        <GhostDashboard reduced={reduced} />
      </div>

      {/* Gradient + runway card */}
      <div className="absolute inset-0 overflow-y-auto px-6"
        style={{ background: 'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.55) 38%, rgba(0,0,0,0.85) 100%)' }}>
      <div className="min-h-full flex items-center justify-center py-4">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.55, ease: EASE }}
          className="glass-depth w-full max-w-md border border-border-hover rounded-2xl px-7 py-5 shadow-[0_24px_60px_rgba(0,0,0,0.6)]"
        >
          <div className="font-mono text-[9.5px] tracking-[2px] text-accent-teal uppercase">
            {linked ? 'Connected' : paid ? 'One step left' : 'Almost there'}
          </div>
          <h1 className="text-bright text-[19px] font-extrabold tracking-[-0.02em] mt-2">
            {linked
              ? 'Broker linked. One sync away.'
              : paid
                ? "Zero positions. Let's fix that."
                : 'This dashboard is waiting for your portfolio.'}
          </h1>
          <p className="text-muted text-[11.5px] leading-relaxed mt-1.5">
            {linked
              ? "Your broker connection is live — Zenith just hasn't received your holdings yet."
              : paid
                ? "Your account is live — Zenith just can't see a portfolio yet. Linking takes about a minute."
                : 'Everything behind this card — live net worth, signals, AI briefings — switches on with the Operator plan.'}
          </p>

          <div className="mt-4">
            {steps.map((s, i) => <RunwayStep key={s.title} step={s} index={i} />)}
          </div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.85, duration: 0.4 }}
            className="mt-5 flex items-center gap-3"
          >
            {paid ? (
              <button
                onClick={() => router.push('/brokers')}
                className="bg-accent-teal text-page text-[12px] font-bold px-5 py-2.5 rounded-xl hover:opacity-90 hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                {linked ? 'Sync holdings →' : 'Link your broker →'}
              </button>
            ) : (
              <a
                href={`${LANDING_URL}/pricing`}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-accent-teal text-page text-[12px] font-bold px-5 py-2.5 rounded-xl hover:opacity-90 hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                Upgrade to Operator →
              </a>
            )}
            <button
              onClick={() => (linked ? onLinked?.() : router.push('/markets'))}
              className="text-muted hover:text-body text-[11px] font-medium transition-colors"
            >
              {linked ? 'Check again' : 'Explore markets first'}
            </button>
          </motion.div>
        </motion.div>
      </div>
      </div>
    </div>
  )
}
