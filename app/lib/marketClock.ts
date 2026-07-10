// Real-world market clock for US equities (NYSE/Nasdaq), DST-correct via Intl.
// Sessions: pre-market 4:00–9:30 ET, regular 9:30–16:00, after-hours 16:00–20:00.

export type MarketSession = 'open' | 'pre' | 'post' | 'closed'

export type MarketStatus = {
  session: MarketSession
  /** Short state label, e.g. "Market open" */
  label: string
  /** Human detail, e.g. "closes in 2h 05m" or "opens Monday 9:30 ET" */
  detail: string
  /** "14:55 ET" */
  etTime: string
}

// Full-day NYSE closures, 2026
const HOLIDAYS = new Set([
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25',
  '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
])
// 13:00 ET early closes
const HALF_DAYS = new Set(['2026-11-27', '2026-12-24'])

type ET = { y: number; mo: number; d: number; h: number; m: number; weekday: number }

function nowET(date = new Date()): ET {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short',
  }).formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'))
  return {
    y: +get('year'), mo: +get('month'), d: +get('day'),
    h: +get('hour') % 24, m: +get('minute'), weekday,
  }
}

const dateKey = (t: ET) =>
  `${t.y}-${String(t.mo).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`

const isTradingDay = (t: ET) =>
  t.weekday !== 0 && t.weekday !== 6 && !HOLIDAYS.has(dateKey(t))

/** Minutes until hh:mm today (negative if past). */
const until = (t: ET, hh: number, mm: number) => (hh * 60 + mm) - (t.h * 60 + t.m)

function fmtDur(mins: number): string {
  const h = Math.floor(mins / 60), m = mins % 60
  if (h === 0) return `${m}m`
  return `${h}h ${String(m).padStart(2, '0')}m`
}

/** Name of the next trading day, as "tomorrow" or a weekday. */
function nextOpenDay(t: ET, from: Date): string {
  // walk forward up to 10 days
  const probe = new Date()
  for (let i = 1; i <= 10; i++) {
    probe.setTime(from.getTime() + i * 86_400_000)
    const p = nowET(probe)
    if (isTradingDay(p)) {
      return i === 1 ? 'tomorrow' : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][p.weekday]
    }
  }
  return 'soon'
}

export function getMarketStatus(date = new Date()): MarketStatus {
  const t = nowET(date)
  const etTime = `${String(t.h).padStart(2, '0')}:${String(t.m).padStart(2, '0')} ET`
  const closeMin = HALF_DAYS.has(dateKey(t)) ? 13 * 60 : 16 * 60
  const mins = t.h * 60 + t.m

  if (isTradingDay(t)) {
    if (mins >= 9 * 60 + 30 && mins < closeMin)
      return { session: 'open', label: 'Market open', detail: `closes in ${fmtDur(closeMin - mins)}`, etTime }
    if (mins >= 4 * 60 && mins < 9 * 60 + 30)
      return { session: 'pre', label: 'Pre-market', detail: `opens in ${fmtDur(until(t, 9, 30))}`, etTime }
    if (mins >= closeMin && mins < 20 * 60)
      return { session: 'post', label: 'After-hours', detail: `until 8:00 pm ET`, etTime }
    if (mins < 4 * 60)
      return { session: 'closed', label: 'Market closed', detail: `pre-market at 4:00 am ET`, etTime }
    // after 20:00 on a trading day
    return { session: 'closed', label: 'Market closed', detail: `opens ${nextOpenDay(t, date)} 9:30 ET`, etTime }
  }

  return { session: 'closed', label: 'Market closed', detail: `opens ${nextOpenDay(t, date)} 9:30 ET`, etTime }
}

/** "Friday, July 10" in ET — for date lines. */
export function etDateLine(date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric',
  }).format(date)
}
