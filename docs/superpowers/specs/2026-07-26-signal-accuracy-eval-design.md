# Signal Accuracy Eval — Design

## Why

Zenith shows a per-holding signal badge (Strong Buy / Buy / Hold / Watch / Sell) derived from
`backend/services/signals.py`: four short-term technical indicators (RSI-14, 20-day momentum,
50-day SMA position, volume surge) run through hand-picked thresholds. Nobody has ever checked
whether this logic actually has predictive value — whether a "Strong Buy" historically correlated
with the stock outperforming the market, or whether it's indistinguishable from noise. Before
users trust real money to a product that surfaces these badges prominently, we need real evidence
either way.

This eval does not change the signal engine. It measures it.

## What "accurate" means here

For each historical day a stock carried a given signal, we look at the stock's return over the
next 10 trading days and subtract SPY's return over the same window. That's the signal's **excess
return over benchmark** for that occurrence — "did owning this stock, because the signal said so,
do better than just holding the market for the same two weeks." A simple "did the price go up"
check was explicitly rejected: in a rising market almost everything goes up, which would make any
signal look falsely good.

## Universe and time window

- **Tickers**: a fixed, sector-diverse basket of 18 — AAPL, MSFT, NVDA (tech), JPM, BAC
  (financials), JNJ, UNH (healthcare), XOM, CVX (energy), AMZN, HD (consumer discretionary), PG,
  KO (staples), CAT, BA (industrials), GOOGL, META (communication), NEE (utilities) — plus SPY as
  the benchmark series.
- **Lookback**: ~2.3 years of daily OHLCV per ticker — 2 years of actual evaluation window, plus a
  ~50-trading-day lead-in buffer so the very first evaluated day still has a real 50-day SMA
  behind it (no partial/degenerate indicators at the start of the window).
- **Forward window**: 10 trading days. Chosen to match the signal engine's own short-term framing
  (RSI-14/momentum-20 are short-horizon reads) — a longer forward window would be testing a claim
  the signal was never making.

## Method — point-in-time reconstruction, no lookahead

The signal engine, as run live in the app, always sees "today" and the recent past. To backtest it
honestly, we must reconstruct what it *would have said* on each historical day using only data
available up to that day — never future data.

For each ticker, for each trading day `D` in the 2-year evaluation window (walking forward day by
day across the full window):

1. Slice the ticker's close/volume history to everything up to and including `D`.
2. Compute RSI(14), 20-day momentum, 50-day-SMA position, and volume surge from that slice only,
   using the exact same indicator functions already in `signals.py` (`_rsi`, `_momentum_pct`,
   `_above_sma`, `_volume_surge`) — not reimplementations. If these functions change later, the
   eval automatically tests the new version.
3. Call `_derive_signal(...)` — the actual production function — to get the signal label for day
   `D`. Same reasoning: we're testing the real logic, not a paraphrase of it.
4. Look up the close price at `D` and at `D + 10 trading days` for both the stock and SPY. Compute
   excess return = (stock forward return) − (SPY forward return).
5. Record one row: `{ticker, date, signal, excess_return}`.

If a ticker fails to fetch (missing data, API error), skip it with a logged warning — don't abort
the whole run over one bad ticker.

## Aggregation and report

Group all recorded rows by signal label. For each of the 5 labels (strong-buy, buy, hold, watch,
sell), compute:

- **N** — number of occurrences
- **Mean excess return** and **median excess return**
- **Standard deviation** of excess return (so a single outlier can't masquerade as a strong
  result)
- **Hit rate** — % of occurrences where excess return was positive (beat SPY)

**The real test is the ordering**, not any single number: does Strong Buy show the highest mean
excess return, Sell the lowest, with Buy/Hold/Watch falling in between in a sensible order? A
signal with real directional value should roughly rank that way. A scrambled ordering, or all
buckets clustering near zero with high standard deviation relative to the mean, is evidence the
signal isn't distinguishing anything real.

## Explicit methodology caveat (goes in the report itself)

Signals are evaluated on **every trading day** a stock carries that label — not just the first day
a new signal appears. A 5-day "Strong Buy" streak contributes 5 overlapping, heavily-correlated
observations (their forward windows mostly overlap), not 5 independent trading opportunities. The
report states this plainly rather than implying more statistical independence than actually
exists — this codebase already shipped one instance of decorative, false-precision statistics
(the unused `confidenceInterval` field elsewhere in `signals.py`); this eval must not repeat that
mistake in the tool whose whole job is checking for it.

## Output

- `backend/scripts/eval_signal_accuracy.py` — a standalone, re-runnable script (not a pytest test
  — this is exploratory research output, not a pass/fail assertion). Re-run anytime the signal
  thresholds change to see the effect.
- Console: a summary table (signal, N, mean, median, stdev, hit rate) printed on run.
- File: a markdown report written to `backend/scripts/eval_results/YYYY-MM-DD-signal-accuracy.md`
  with the full table, the ordering interpretation, and the methodology caveat above.

## Dependencies

`pandas` (already a transitive dependency via existing portfolio-trend code) and `yfinance`
(already a direct dependency) — no new packages required.

## Explicitly out of scope for this pass

- Statistical significance testing (t-tests, confidence intervals on the mean) — the design
  intentionally avoids adding more precision-flavored numbers until the basic ordering check has
  been run once and looked at. If the results look promising enough to act on, a rigor pass is a
  natural follow-up.
- Sector-specific or per-ticker benchmarks (only SPY, uniformly).
- Any UI surface — this is a backend research script only.
- Changing the signal engine itself based on results — that's a decision for a separate,
  follow-up conversation once we see what the eval actually shows.
