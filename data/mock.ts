// data/mock.ts

export type Broker = {
  name: string
  accounts: string
  value: string
}

export type Metric = {
  label: string
  value: string
  change: string
  direction: 'up' | 'down' | 'neutral'
}

export type Position = {
  ticker: string
  company: string
  shares: number
  value: string
  allocation: number
  dayChange: number
  color: string
  // XSE — Explainable Signal Engine
  signal: 'buy' | 'hold' | 'sell' | 'watch'
  signalStrength: number       // 0–100
  signalNarrative: string
  signalFactors: { name: string; fired: boolean; reliability: number }[]
  confidenceInterval: [number, number]  // e.g. [-2.1, 8.4]
  // Anti-Convergence Engine
  crowdScore: number           // 0–100, higher = more crowded
  crowdLabel: 'unique' | 'moderate' | 'crowded' | 'saturated'
}

export type Sector = {
  name: string
  percentage: number
  color: string
}

export type NewsItem = {
  impact: 'high' | 'medium' | 'low'
  ticker: string
  headline: string
  source: string
  ago: string
  // Macro Context Injector
  macroVector: 'hawkish' | 'dovish' | 'risk-on' | 'risk-off' | 'neutral'
  affectedTickers: string[]
}

export type ChatMessage = {
  role: 'user' | 'ai'
  content: string
}

export type SuggestionChip = {
  label: string
}

// Regime Switcher
export type MarketRegime = {
  trend: 'trending' | 'mean-reverting' | 'choppy'
  volatility: 'low' | 'moderate' | 'high'
  sentiment: 'risk-on' | 'risk-off' | 'neutral'
  activeStrategies: string[]
  suppressedStrategies: string[]
  detectedAt: string
}

// Macro Context
export type MacroContext = {
  summary: string
  dominantVector: 'hawkish' | 'dovish' | 'risk-on' | 'risk-off' | 'neutral'
  sources: string[]
  injectedAt: string
  portfolioImpact: string
}

// Execution Intelligence
export type ExecutionWindow = {
  recommended: string
  liquidityScore: number   // 0–100
  projectedSlippage: string
  venueAdvice: string
}

export const BROKERS: Broker[] = [
  { name: 'Fidelity',   accounts: '2 accounts', value: '$184,320' },
  { name: 'Robinhood',  accounts: '1 account',  value: '$88,001'  },
  { name: 'Schwab',     accounts: 'IRA',         value: '$12,400'  },
]

export const METRICS: Metric[] = [
  { label: 'Total Value',     value: '$284,721', change: '+$6,723 today',        direction: 'up'      },
  { label: 'Day Return',      value: '+$6,723',  change: '+2.42% vs yesterday',  direction: 'up'      },
  { label: 'YTD Return',      value: '+18.2%',   change: '+4.1% vs S&P 500',     direction: 'up'      },
  { label: 'Cash Available',  value: '$12,400',  change: 'across all accounts',  direction: 'neutral' },
]

export const MARKET_REGIME: MarketRegime = {
  trend: 'trending',
  volatility: 'high',
  sentiment: 'risk-on',
  activeStrategies: ['Momentum', 'Breakout', 'Earnings Drift'],
  suppressedStrategies: ['Mean Reversion', 'Pairs Trading'],
  detectedAt: '14:15 ET',
}

export const MACRO_CONTEXT: MacroContext = {
  summary: 'Fed minutes signal no cuts before Q1 2026. NVIDIA earnings beat injects risk-on momentum into semis. Macro tailwind favors tech overweight.',
  dominantVector: 'risk-on',
  sources: ['Fed Minutes', 'NVDA Earnings Transcript', 'Finnhub Sentiment'],
  injectedAt: '14:10 ET',
  portfolioImpact: 'Your 68% tech allocation is aligned with current macro vector. AAPL may face headwinds from supply chain news.',
}

export const EXECUTION_WINDOW: ExecutionWindow = {
  recommended: '14:45–15:15 ET',
  liquidityScore: 82,
  projectedSlippage: '~0.04%',
  venueAdvice: 'Route via Fidelity — tighter spreads on NVDA vs Robinhood at this hour.',
}

export const POSITIONS: Position[] = [
  {
    ticker: 'NVDA',
    company: 'NVIDIA Corp',
    shares: 24,
    value: '$101,496',
    allocation: 35.6,
    dayChange: 3.21,
    color: '#4a9eff',
    signal: 'hold',
    signalStrength: 74,
    signalNarrative: 'Momentum signal fired post-earnings. Forward P/E elevated at 35x but PEG ratio of 0.94 justifies growth premium. Hold — do not add at this concentration.',
    signalFactors: [
      { name: 'Earnings Beat >10%',        fired: true,  reliability: 81 },
      { name: 'Revenue Acceleration',      fired: true,  reliability: 76 },
      { name: 'Insider Buy',               fired: false, reliability: 68 },
      { name: 'RSI Overbought (>75)',       fired: true,  reliability: 55 },
    ],
    confidenceInterval: [1.2, 9.8],
    crowdScore: 78,
    crowdLabel: 'crowded',
  },
  {
    ticker: 'AAPL',
    company: 'Apple Inc',
    shares: 118,
    value: '$62,350',
    allocation: 21.9,
    dayChange: -0.84,
    color: '#00d4aa',
    signal: 'watch',
    signalStrength: 41,
    signalNarrative: 'Supply chain ramp is bullish for September cycle but near-term macro headwinds from dollar strength weigh on international revenue. No clear signal — watching.',
    signalFactors: [
      { name: 'Supply Chain Ramp',          fired: true,  reliability: 63 },
      { name: 'Dollar Strength Headwind',   fired: true,  reliability: 71 },
      { name: 'Product Cycle Breakout',     fired: false, reliability: 74 },
      { name: 'Sentiment Positive',         fired: false, reliability: 58 },
    ],
    confidenceInterval: [-3.4, 5.1],
    crowdScore: 52,
    crowdLabel: 'moderate',
  },
  {
    ticker: 'MSFT',
    company: 'Microsoft Corp',
    shares: 85,
    value: '$36,720',
    allocation: 12.9,
    dayChange: 1.43,
    color: '#a78bfa',
    signal: 'buy',
    signalStrength: 83,
    signalNarrative: 'Azure AI attach rate accelerating. Copilot monetization ahead of consensus estimates. Regime favors cloud infrastructure. High-conviction buy on dips.',
    signalFactors: [
      { name: 'Cloud Revenue Acceleration', fired: true,  reliability: 84 },
      { name: 'AI Attach Rate Rising',      fired: true,  reliability: 79 },
      { name: 'Valuation Below Peer Avg',   fired: true,  reliability: 72 },
      { name: 'Insider Activity',           fired: false, reliability: 61 },
    ],
    confidenceInterval: [2.8, 11.4],
    crowdScore: 29,
    crowdLabel: 'unique',
  },
  {
    ticker: 'TSLA',
    company: 'Tesla Inc',
    shares: 65,
    value: '$28,990',
    allocation: 10.2,
    dayChange: 1.12,
    color: '#f59e0b',
    signal: 'sell',
    signalStrength: 67,
    signalNarrative: 'Margin compression continuing. FSD still not monetized at scale. Regime shift away from speculative growth names. Signal: reduce on strength.',
    signalFactors: [
      { name: 'Margin Compression',         fired: true,  reliability: 77 },
      { name: 'Deliveries Miss',            fired: true,  reliability: 69 },
      { name: 'Regime: Risk-Off Signal',    fired: false, reliability: 64 },
      { name: 'Short Interest Rising',      fired: true,  reliability: 58 },
    ],
    confidenceInterval: [-8.2, -1.4],
    crowdScore: 61,
    crowdLabel: 'crowded',
  },
  {
    ticker: 'AMZN',
    company: 'Amazon.com Inc',
    shares: 42,
    value: '$22,848',
    allocation: 8.0,
    dayChange: 0.67,
    color: '#ec4899',
    signal: 'buy',
    signalStrength: 71,
    signalNarrative: 'AWS reacceleration confirmed. Ad revenue diversification reduces retail margin dependency. Differentiated signal — low crowd saturation on this thesis.',
    signalFactors: [
      { name: 'AWS Revenue Beat',           fired: true,  reliability: 82 },
      { name: 'Ad Revenue Diversification', fired: true,  reliability: 74 },
      { name: 'Retail Margin Recovery',     fired: false, reliability: 66 },
      { name: 'Valuation Compression Done', fired: true,  reliability: 71 },
    ],
    confidenceInterval: [1.9, 8.7],
    crowdScore: 22,
    crowdLabel: 'unique',
  },
  {
    ticker: 'GOOGL',
    company: 'Alphabet Inc',
    shares: 28,
    value: '$16,917',
    allocation: 5.9,
    dayChange: -0.22,
    color: '#6366f1',
    signal: 'hold',
    signalStrength: 55,
    signalNarrative: 'AI search integration risk partially priced in. YouTube ad recovery ongoing. Mixed signals — hold at current weight.',
    signalFactors: [
      { name: 'Search Market Share Hold',   fired: true,  reliability: 65 },
      { name: 'YouTube Ad Recovery',        fired: true,  reliability: 68 },
      { name: 'AI Disruption Risk',         fired: true,  reliability: 59 },
      { name: 'Cloud Acceleration',         fired: false, reliability: 72 },
    ],
    confidenceInterval: [-2.1, 6.3],
    crowdScore: 44,
    crowdLabel: 'moderate',
  },
  {
    ticker: 'META',
    company: 'Meta Platforms',
    shares: 12,
    value: '$9,000',
    allocation: 3.2,
    dayChange: 2.18,
    color: '#14b8a6',
    signal: 'buy',
    signalStrength: 88,
    signalNarrative: 'Threads monetization beginning. Reels ad load expanding. Reality Labs losses stabilizing. Highest-conviction signal in portfolio — contrarian vs consensus underweight.',
    signalFactors: [
      { name: 'Ad Revenue Reacceleration',  fired: true,  reliability: 86 },
      { name: 'Reels Engagement Rising',    fired: true,  reliability: 81 },
      { name: 'Reality Labs Loss Stable',   fired: true,  reliability: 67 },
      { name: 'Consensus Underweight',      fired: true,  reliability: 73 },
    ],
    confidenceInterval: [3.4, 14.2],
    crowdScore: 18,
    crowdLabel: 'unique',
  },
]

export const SECTORS: Sector[] = [
  { name: 'Technology', percentage: 68, color: '#4a9eff' },
  { name: 'Consumer',   percentage: 14, color: '#00d4aa' },
  { name: 'Automotive', percentage: 10, color: '#f59e0b' },
  { name: 'Other',      percentage:  8, color: '#6366f1' },
]

export const NEWS: NewsItem[] = [
  {
    impact: 'high',
    ticker: 'NVDA',
    headline: 'NVIDIA Q3 earnings beat estimates by 12% — data center revenue surges to $18.4B',
    source: 'Reuters',
    ago: '23 min ago',
    macroVector: 'risk-on',
    affectedTickers: ['NVDA', 'AMD', 'MSFT'],
  },
  {
    impact: 'medium',
    ticker: 'AAPL',
    headline: 'Apple begins iPhone 17 supply chain ramp ahead of September launch',
    source: 'Bloomberg',
    ago: '1 hr ago',
    macroVector: 'neutral',
    affectedTickers: ['AAPL'],
  },
  {
    impact: 'high',
    ticker: 'FED',
    headline: 'Fed minutes: No rate cuts before Q1 2026 — committee sees inflation sticky above 2.5%',
    source: 'WSJ',
    ago: '2 hr ago',
    macroVector: 'hawkish',
    affectedTickers: ['AAPL', 'AMZN', 'GOOGL', 'META'],
  },
  {
    impact: 'medium',
    ticker: 'MSFT',
    headline: 'Azure AI attach rate hits 34% of enterprise customers — ahead of consensus 28%',
    source: 'Bloomberg',
    ago: '3 hr ago',
    macroVector: 'risk-on',
    affectedTickers: ['MSFT', 'GOOGL'],
  },
]

export const AI_MESSAGES: ChatMessage[] = [
  {
    role: 'ai',
    content: "Good afternoon. Your portfolio is up +2.42% today — NVDA is leading with +3.21% following strong earnings. Current regime: TRENDING · HIGH VOL · RISK-ON.\n\nMacro context injected: Fed hawkish stance + NVDA earnings beat. Your 68% tech allocation is aligned with the active macro vector.\n\nOne flag: NVDA and TSLA signals are showing crowd saturation. Want me to run an anti-convergence analysis?",
  },
  {
    role: 'user',
    content: 'Is NVDA overvalued at current prices?',
  },
  {
    role: 'ai',
    content: "XSE Analysis — NVDA:\n\nForward P/E: 35x (vs sector avg 22x)\nPEG Ratio: 0.94 — below 1.0 suggests growth-adjusted value\nDCF Fair Value: ~$4,100–$4,600\nConfidence Interval: +1.2% to +9.8%\n\nSignal factors that fired: Earnings Beat >10% (81% historical reliability), Revenue Acceleration (76%), RSI Overbought (55%).\n\nCrowd score: 78/100 — this thesis is crowded. 3,200+ retail traders hold similar long setups on TradePal and StockTwits.\n\nRecommendation: Hold, stop-loss at $3,800. Don't add — your 35.6% allocation is already at max concentration and the crowd is ahead of you.",
  },
]

export const AI_SUGGESTIONS: SuggestionChip[] = [
  { label: 'Run anti-convergence scan on my positions' },
  { label: "What's my portfolio's regime exposure?" },
  { label: 'Explain the MSFT buy signal' },
  { label: 'Optimize execution window for today' },
]
