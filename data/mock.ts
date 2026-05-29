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
  allocation: number  // percentage 0-100
  dayChange: number   // percentage, positive or negative
  color: string       // hex color for allocation bar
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
}

export type ChatMessage = {
  role: 'user' | 'ai'
  content: string
}

export type SuggestionChip = {
  label: string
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

export const POSITIONS: Position[] = [
  { ticker: 'NVDA',  company: 'NVIDIA Corp',     shares: 24,  value: '$101,496', allocation: 35.6, dayChange:  3.21, color: '#4a9eff' },
  { ticker: 'AAPL',  company: 'Apple Inc',        shares: 118, value: '$62,350',  allocation: 21.9, dayChange: -0.84, color: '#00d4aa' },
  { ticker: 'MSFT',  company: 'Microsoft Corp',   shares: 85,  value: '$36,720',  allocation: 12.9, dayChange:  1.43, color: '#a78bfa' },
  { ticker: 'TSLA',  company: 'Tesla Inc',         shares: 65,  value: '$28,990',  allocation: 10.2, dayChange:  1.12, color: '#f59e0b' },
  { ticker: 'AMZN',  company: 'Amazon.com Inc',   shares: 42,  value: '$22,848',  allocation:  8.0, dayChange:  0.67, color: '#ec4899' },
  { ticker: 'GOOGL', company: 'Alphabet Inc',     shares: 28,  value: '$16,917',  allocation:  5.9, dayChange: -0.22, color: '#6366f1' },
  { ticker: 'META',  company: 'Meta Platforms',   shares: 12,  value: '$9,000',   allocation:  3.2, dayChange:  2.18, color: '#14b8a6' },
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
    headline: 'NVIDIA Q3 earnings beat estimates by 12% — data center revenue surges',
    source: 'Reuters',
    ago: '23 min ago',
  },
  {
    impact: 'medium',
    ticker: 'AAPL',
    headline: 'Apple begins iPhone 17 supply chain ramp ahead of September launch',
    source: 'Bloomberg',
    ago: '1 hr ago',
  },
  {
    impact: 'low',
    ticker: 'Market',
    headline: 'Fed signals no rate changes before Q1 2026, minutes show',
    source: 'WSJ',
    ago: '2 hr ago',
  },
]

export const AI_MESSAGES: ChatMessage[] = [
  {
    role: 'ai',
    content: "Good afternoon. Your portfolio is up +2.42% today — NVDA is leading with +3.21% following strong earnings data. Your tech allocation is at 68%, which is above a typical 40–50% target. Want me to run a rebalancing analysis?",
  },
  {
    role: 'user',
    content: 'Is NVDA overvalued at current prices?',
  },
  {
    role: 'ai',
    content: "Based on current DCF and comparables analysis:\n\nForward P/E: 35x (vs sector avg 22x)\nPEG Ratio: 0.94 — below 1.0 suggests growth-adjusted value\nDCF Fair Value: ~$4,100–$4,600\n\nNVDA is expensive on traditional metrics but justified given AI infrastructure tailwinds. My recommendation: hold, with a stop-loss at $3,800. Don't size up further — your 35% allocation is already high.",
  },
]

export const AI_SUGGESTIONS: SuggestionChip[] = [
  { label: 'Should I rebalance my tech exposure?' },
  { label: "What's my portfolio's beta vs S&P 500?" },
  { label: "Summarize today's news impact on my holdings" },
]
