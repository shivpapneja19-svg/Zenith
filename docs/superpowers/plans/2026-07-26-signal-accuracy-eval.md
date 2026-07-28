# Signal Accuracy Eval Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a re-runnable backtest script that measures whether Zenith's Strong Buy/Buy/Hold/Watch/Sell signal engine (`backend/services/signals.py`) has real predictive value, by reconstructing what the signal would have said on each historical day (no lookahead) and comparing each stock's subsequent 10-day return against SPY over the same window.

**Architecture:** One standalone script, `backend/scripts/eval_signal_accuracy.py`, built from small pure functions (fetch history, reconstruct a point-in-time signal, compute excess return, aggregate by signal type, format a markdown report). It imports and calls the *actual* `_rsi`/`_momentum_pct`/`_above_sma`/`_volume_surge`/`_derive_signal` functions from `services/signals.py` directly — never reimplements them — so the eval always tests the real production logic. The riskiest part (no lookahead bias) gets an explicit unit test with synthetic data; the parts that need real network data (yfinance fetch) get mocked in tests and are verified for real via a manual full run at the end.

**Tech Stack:** Python 3.9, pandas (already available transitively via `yfinance`), yfinance (already a dependency), pytest (existing test suite).

---

## Before you start

All commands below assume you're in `/Users/shiv/Downloads/zenith/backend`. All existing backend packages (`services/`, `routers/`, `models/`) have an `__init__.py` — this plan follows that convention for the new `scripts/` package.

```bash
cd /Users/shiv/Downloads/zenith/backend
```

---

### Task 1: Package skeleton + pure return-calculation helper

**Files:**
- Create: `backend/scripts/__init__.py`
- Create: `backend/scripts/eval_signal_accuracy.py`
- Test: `backend/tests/test_eval_signal_accuracy.py`

- [ ] **Step 1: Create the empty package file**

```bash
mkdir -p scripts
touch scripts/__init__.py
```

- [ ] **Step 2: Write the failing test for the return-calculation helper**

Create `backend/tests/test_eval_signal_accuracy.py` with this content:

```python
# backend/tests/test_eval_signal_accuracy.py
from scripts.eval_signal_accuracy import _pct_return


def test_pct_return_positive():
    assert _pct_return(entry=100.0, exit=110.0) == 0.10


def test_pct_return_negative():
    assert round(_pct_return(entry=200.0, exit=180.0), 4) == -0.10
```

- [ ] **Step 3: Run test to verify it fails**

Run: `python3 -m pytest tests/test_eval_signal_accuracy.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'scripts.eval_signal_accuracy'` (the file doesn't exist yet).

- [ ] **Step 4: Create the script file with just this helper**

Create `backend/scripts/eval_signal_accuracy.py` with this content:

```python
# backend/scripts/eval_signal_accuracy.py
"""
Backtests whether Zenith's signal engine (services/signals.py) has real
predictive value: for each historical day a stock carried a given signal,
was its subsequent return better or worse than just holding SPY over the
same window?

Re-run any time the signal thresholds in services/signals.py change:

    cd backend && python3 scripts/eval_signal_accuracy.py

Writes a summary to stdout and a full report to
backend/scripts/eval_results/<run-date>-signal-accuracy.md
"""
from __future__ import annotations

import os
from datetime import date, timedelta

import pandas as pd
import yfinance as yf

from services.signals import _above_sma, _derive_signal, _momentum_pct, _rsi, _volume_surge

TICKERS = [
    "AAPL", "MSFT", "NVDA",   # tech
    "JPM", "BAC",             # financials
    "JNJ", "UNH",             # healthcare
    "XOM", "CVX",             # energy
    "AMZN", "HD",             # consumer discretionary
    "PG", "KO",               # consumer staples
    "CAT", "BA",              # industrials
    "GOOGL", "META",          # communication
    "NEE",                    # utilities
]
BENCHMARK = "SPY"

# ~2.3 years of calendar days: 2 years of evaluation window, plus enough
# lead-in for a real 50-day SMA at the start of the window, plus enough
# tail room to look 10 trading days past the last evaluated day.
FETCH_CALENDAR_DAYS = 850
LEAD_IN_DAYS = 50
FORWARD_DAYS = 10

# Canonical display order — the whole point of the eval is checking whether
# this ordering holds in the actual excess-return numbers.
SIGNAL_ORDER = ["strong-buy", "buy", "hold", "watch", "sell"]


def _pct_return(entry: float, exit: float) -> float:
    """(exit - entry) / entry. Assumes entry is a real, nonzero trading price."""
    return (exit - entry) / entry
```

- [ ] **Step 5: Run test to verify it passes**

Run: `python3 -m pytest tests/test_eval_signal_accuracy.py -v`
Expected: `2 passed`

- [ ] **Step 6: Commit**

```bash
git add backend/scripts/__init__.py backend/scripts/eval_signal_accuracy.py backend/tests/test_eval_signal_accuracy.py
git commit -m "Signal eval: package skeleton + return calc helper"
```

---

### Task 2: Point-in-time signal reconstruction (the no-lookahead guarantee)

This is the part where a bug would invisibly invalidate the whole eval, so it gets the most careful test: proving that changing prices *after* the day being evaluated never changes the signal computed *for* that day.

**Files:**
- Modify: `backend/scripts/eval_signal_accuracy.py`
- Test: `backend/tests/test_eval_signal_accuracy.py`

- [ ] **Step 1: Write the failing test**

Add to `backend/tests/test_eval_signal_accuracy.py`:

```python
import pandas as pd

from scripts.eval_signal_accuracy import evaluate_ticker


def _flat_history(n: int, price: float = 100.0, volume: float = 1_000_000.0) -> pd.DataFrame:
    dates = pd.date_range("2024-01-01", periods=n, freq="D")
    return pd.DataFrame({"Close": [price] * n, "Volume": [volume] * n}, index=dates)


def test_evaluate_ticker_ignores_future_prices():
    """
    A crash placed *after* the evaluated day must not change the signal
    recorded for that day — that would mean the eval is looking into the
    future, which would invalidate every result it produces.
    """
    n = 80
    lead_in = 50
    forward = 10

    hist_a = _flat_history(n)
    hist_b = _flat_history(n)
    # Crash the price starting the day *after* the last evaluated day
    # (index lead_in, since the loop evaluates lead_in .. n-forward-1).
    crash_start = lead_in + 1
    hist_b.loc[hist_b.index[crash_start:], "Close"] = 10.0

    bench = _flat_history(n)

    rows_a = evaluate_ticker("TEST", hist_a, bench, lead_in, forward)
    rows_b = evaluate_ticker("TEST", hist_b, bench, lead_in, forward)

    # Both runs must agree on the signal recorded for the very first
    # evaluated day (index lead_in) — the crash at crash_start hasn't
    # happened yet as of that day, so it must not be visible to it.
    assert rows_a[0]["signal"] == rows_b[0]["signal"]
    assert rows_a[0]["date"] == rows_b[0]["date"]


def test_evaluate_ticker_returns_one_row_per_evaluated_day():
    n = 80
    lead_in = 50
    forward = 10
    hist = _flat_history(n)
    bench = _flat_history(n)

    rows = evaluate_ticker("TEST", hist, bench, lead_in, forward)

    # Evaluates every day from lead_in up to (but not including) n - forward,
    # since anything closer to the end has no forward window to measure yet.
    assert len(rows) == n - forward - lead_in
    assert all(r["ticker"] == "TEST" for r in rows)
    assert all("signal" in r and "excess_return" in r for r in rows)


def test_evaluate_ticker_flat_prices_give_zero_excess_return():
    """Stock and benchmark both flat -> zero return for both -> zero excess."""
    n = 80
    hist = _flat_history(n)
    bench = _flat_history(n)

    rows = evaluate_ticker("TEST", hist, bench, 50, 10)

    assert all(r["excess_return"] == 0.0 for r in rows)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python3 -m pytest tests/test_eval_signal_accuracy.py -v`
Expected: FAIL with `ImportError: cannot import name 'evaluate_ticker'`

- [ ] **Step 3: Implement `evaluate_ticker`**

Add to `backend/scripts/eval_signal_accuracy.py` (after `_pct_return`):

```python
def evaluate_ticker(
    ticker: str,
    hist: pd.DataFrame,
    benchmark_hist: pd.DataFrame,
    lead_in: int,
    forward_days: int,
) -> list[dict]:
    """
    Walks forward through `hist` day by day. For each day, reconstructs the
    signal using only data up to and including that day (no lookahead),
    then records that day's signal alongside the stock's excess return over
    `forward_days` trading days versus the benchmark over the same window.

    `hist` and `benchmark_hist` are DataFrames with a "Close" and "Volume"
    column, indexed by trading date (as returned by yfinance).
    """
    closes = hist["Close"].tolist()
    volumes = hist["Volume"].tolist()
    dates = hist.index.tolist()

    bench_by_date = dict(zip(benchmark_hist.index.tolist(), benchmark_hist["Close"].tolist()))

    rows: list[dict] = []
    n = len(closes)
    for d in range(lead_in, n - forward_days):
        closes_so_far = closes[: d + 1]
        volumes_so_far = volumes[: d + 1]

        rsi = _rsi(closes_so_far)
        momentum = _momentum_pct(closes_so_far)
        above_sma = _above_sma(closes_so_far)
        vol_surge = _volume_surge(volumes_so_far)
        signal = _derive_signal(rsi, momentum, above_sma, vol_surge)["signal"]

        entry_date, exit_date = dates[d], dates[d + forward_days]
        if entry_date not in bench_by_date or exit_date not in bench_by_date:
            continue  # benchmark data gap on one of these dates — skip this row

        stock_return = _pct_return(closes[d], closes[d + forward_days])
        bench_return = _pct_return(bench_by_date[entry_date], bench_by_date[exit_date])

        rows.append({
            "ticker": ticker,
            "date": entry_date,
            "signal": signal,
            "excess_return": stock_return - bench_return,
        })
    return rows
```

- [ ] **Step 4: Run test to verify it passes**

Run: `python3 -m pytest tests/test_eval_signal_accuracy.py -v`
Expected: `5 passed`

- [ ] **Step 5: Commit**

```bash
git add backend/scripts/eval_signal_accuracy.py backend/tests/test_eval_signal_accuracy.py
git commit -m "Signal eval: point-in-time signal reconstruction with no-lookahead test"
```

---

### Task 3: History fetching (mocked in tests, real in practice)

**Files:**
- Modify: `backend/scripts/eval_signal_accuracy.py`
- Test: `backend/tests/test_eval_signal_accuracy.py`

- [ ] **Step 1: Write the failing test**

Add to `backend/tests/test_eval_signal_accuracy.py`:

```python
from unittest.mock import MagicMock, patch

from scripts.eval_signal_accuracy import fetch_history


@patch("scripts.eval_signal_accuracy.yf.Ticker")
def test_fetch_history_selects_close_and_volume(mock_ticker_cls):
    fake_df = pd.DataFrame({
        "Open": [1.0, 2.0],
        "Close": [10.0, 11.0],
        "Volume": [100.0, 200.0],
        "Dividends": [0.0, 0.0],
    }, index=pd.date_range("2024-01-01", periods=2))
    mock_ticker_cls.return_value.history.return_value = fake_df

    result = fetch_history("AAPL", 30)

    assert list(result.columns) == ["Close", "Volume"]
    assert len(result) == 2


@patch("scripts.eval_signal_accuracy.yf.Ticker")
def test_fetch_history_returns_empty_df_on_error(mock_ticker_cls):
    mock_ticker_cls.return_value.history.side_effect = Exception("network error")

    result = fetch_history("BADTICKER", 30)

    assert result.empty
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python3 -m pytest tests/test_eval_signal_accuracy.py -v`
Expected: FAIL with `ImportError: cannot import name 'fetch_history'`

- [ ] **Step 3: Implement `fetch_history`**

Add to `backend/scripts/eval_signal_accuracy.py` (after `evaluate_ticker`):

```python
def fetch_history(ticker: str, calendar_days: int) -> pd.DataFrame:
    """
    Fetches daily Close/Volume history for `ticker` over the last
    `calendar_days` days. Returns an empty DataFrame (never raises) if the
    fetch fails, so one bad ticker doesn't abort the whole eval run.
    """
    end = date.today()
    start = end - timedelta(days=calendar_days)
    try:
        df = yf.Ticker(ticker).history(start=start.isoformat(), end=end.isoformat())
        if df.empty:
            return pd.DataFrame()
        return df[["Close", "Volume"]]
    except Exception as exc:
        print(f"  ! failed to fetch {ticker}: {exc}")
        return pd.DataFrame()
```

- [ ] **Step 4: Run test to verify it passes**

Run: `python3 -m pytest tests/test_eval_signal_accuracy.py -v`
Expected: `7 passed`

- [ ] **Step 5: Commit**

```bash
git add backend/scripts/eval_signal_accuracy.py backend/tests/test_eval_signal_accuracy.py
git commit -m "Signal eval: history fetching with mocked tests"
```

---

### Task 4: Aggregation by signal type

**Files:**
- Modify: `backend/scripts/eval_signal_accuracy.py`
- Test: `backend/tests/test_eval_signal_accuracy.py`

- [ ] **Step 1: Write the failing test**

Add to `backend/tests/test_eval_signal_accuracy.py`:

```python
from scripts.eval_signal_accuracy import aggregate_results


def test_aggregate_results_computes_stats_per_signal():
    rows = [
        {"ticker": "A", "date": "2024-01-01", "signal": "strong-buy", "excess_return": 0.05},
        {"ticker": "A", "date": "2024-01-02", "signal": "strong-buy", "excess_return": 0.03},
        {"ticker": "A", "date": "2024-01-03", "signal": "sell", "excess_return": -0.02},
        {"ticker": "A", "date": "2024-01-04", "signal": "sell", "excess_return": 0.01},
    ]

    agg = aggregate_results(rows)

    assert list(agg.index) == ["strong-buy", "sell"]  # canonical order, only occurring signals
    assert agg.loc["strong-buy", "n"] == 2
    assert round(agg.loc["strong-buy", "mean_excess"], 4) == 0.04
    assert agg.loc["strong-buy", "hit_rate"] == 1.0  # both positive
    assert agg.loc["sell", "n"] == 2
    assert agg.loc["sell", "hit_rate"] == 0.5  # one positive, one negative


def test_aggregate_results_empty_input():
    agg = aggregate_results([])
    assert list(agg.columns) == ["n", "mean_excess", "median_excess", "stdev_excess", "hit_rate"]
    assert len(agg) == 0
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python3 -m pytest tests/test_eval_signal_accuracy.py -v`
Expected: FAIL with `ImportError: cannot import name 'aggregate_results'`

- [ ] **Step 3: Implement `aggregate_results`**

Add to `backend/scripts/eval_signal_accuracy.py` (after `fetch_history`):

```python
def aggregate_results(rows: list[dict]) -> pd.DataFrame:
    """
    Groups signal-day rows by signal label and computes, per label:
    sample size, mean/median/stdev of excess return, and hit rate (% of
    occurrences that beat the benchmark). Rows are ordered by SIGNAL_ORDER,
    skipping any label that never occurred in `rows`.
    """
    columns = ["n", "mean_excess", "median_excess", "stdev_excess", "hit_rate"]
    if not rows:
        return pd.DataFrame(columns=columns)

    df = pd.DataFrame(rows)
    grouped = df.groupby("signal")["excess_return"].agg(
        n="count", mean_excess="mean", median_excess="median", stdev_excess="std",
    )
    grouped["stdev_excess"] = grouped["stdev_excess"].fillna(0.0)  # single-occurrence groups
    grouped["hit_rate"] = df.groupby("signal")["excess_return"].apply(lambda s: (s > 0).mean())

    order = [s for s in SIGNAL_ORDER if s in grouped.index]
    return grouped.reindex(order)
```

- [ ] **Step 4: Run test to verify it passes**

Run: `python3 -m pytest tests/test_eval_signal_accuracy.py -v`
Expected: `9 passed`

- [ ] **Step 5: Commit**

```bash
git add backend/scripts/eval_signal_accuracy.py backend/tests/test_eval_signal_accuracy.py
git commit -m "Signal eval: aggregate excess returns by signal type"
```

---

### Task 5: Markdown report formatting

**Files:**
- Modify: `backend/scripts/eval_signal_accuracy.py`
- Test: `backend/tests/test_eval_signal_accuracy.py`

- [ ] **Step 1: Write the failing test**

Add to `backend/tests/test_eval_signal_accuracy.py`:

```python
from scripts.eval_signal_accuracy import format_report


def test_format_report_includes_methodology_caveat_and_table():
    rows = [
        {"ticker": "A", "date": "2024-01-01", "signal": "strong-buy", "excess_return": 0.05},
        {"ticker": "A", "date": "2024-01-02", "signal": "sell", "excess_return": -0.02},
    ]
    agg = aggregate_results(rows)

    report = format_report(agg, run_date="2026-07-26", n_tickers=18, total_rows=2)

    assert "2026-07-26" in report
    assert "18" in report
    assert "strong-buy" in report
    assert "overlapping" in report.lower()  # the methodology caveat, not implied silently
    assert "SPY" in report
```

Add this new import line at the top of the test file, alongside the existing ones:

```python
from scripts.eval_signal_accuracy import format_report
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python3 -m pytest tests/test_eval_signal_accuracy.py -v`
Expected: FAIL with `ImportError: cannot import name 'format_report'`

- [ ] **Step 3: Implement `format_report`**

Add to `backend/scripts/eval_signal_accuracy.py` (after `aggregate_results`):

```python
def format_report(agg: pd.DataFrame, run_date: str, n_tickers: int, total_rows: int) -> str:
    """Renders the full markdown report, including the methodology caveat."""
    lines = [
        f"# Signal Accuracy Eval — {run_date}",
        "",
        f"Universe: {n_tickers} tickers, benchmarked against SPY. "
        f"{total_rows} total signal-days evaluated over a 2-year window, "
        f"each measured on its subsequent 10-trading-day excess return.",
        "",
        "| Signal | N | Mean excess | Median excess | Stdev | Hit rate |",
        "|---|---|---|---|---|---|",
    ]
    for signal, row in agg.iterrows():
        lines.append(
            f"| {signal} | {int(row['n'])} | {row['mean_excess']:+.2%} | "
            f"{row['median_excess']:+.2%} | {row['stdev_excess']:.2%} | {row['hit_rate']:.0%} |"
        )
    lines += [
        "",
        "**How to read this:** the real test is whether the rows above are ordered with "
        "strong-buy showing the highest mean excess return and sell the lowest, in a "
        "sensible progression — not any single number in isolation.",
        "",
        "**Methodology caveat:** signals are evaluated on every trading day a stock carried "
        "that label, not just the first day a new signal appeared. A multi-day signal streak "
        "contributes multiple overlapping, correlated observations (their 10-day forward "
        "windows mostly overlap), not that many independent trading opportunities. Read the "
        "sample sizes above with that in mind.",
    ]
    return "\n".join(lines) + "\n"
```

- [ ] **Step 4: Run test to verify it passes**

Run: `python3 -m pytest tests/test_eval_signal_accuracy.py -v`
Expected: `10 passed`

- [ ] **Step 5: Commit**

```bash
git add backend/scripts/eval_signal_accuracy.py backend/tests/test_eval_signal_accuracy.py
git commit -m "Signal eval: markdown report formatting"
```

---

### Task 6: Wire up `main()` and run it for real

This is the one step in the whole plan that isn't covered by a pytest assertion — it hits live yfinance data and writes a real file, which is inherently non-deterministic (market data changes every day). Verification here is running it and reading the output, not an automated assertion.

**Files:**
- Modify: `backend/scripts/eval_signal_accuracy.py`

- [ ] **Step 1: Add `main()` and the script entry point**

Add to `backend/scripts/eval_signal_accuracy.py` (after `format_report`):

```python
def main() -> None:
    run_date = date.today().isoformat()

    print(f"Fetching {BENCHMARK} benchmark history...")
    benchmark_hist = fetch_history(BENCHMARK, FETCH_CALENDAR_DAYS)
    if benchmark_hist.empty:
        print("Could not fetch benchmark data. Aborting.")
        return

    all_rows: list[dict] = []
    for ticker in TICKERS:
        print(f"Evaluating {ticker}...")
        hist = fetch_history(ticker, FETCH_CALENDAR_DAYS)
        min_rows_needed = LEAD_IN_DAYS + FORWARD_DAYS + 20  # +20: want a meaningful eval window, not just a few days
        if hist.empty or len(hist) < min_rows_needed:
            print(f"  ! skipping {ticker}: insufficient history ({len(hist)} rows)")
            continue
        rows = evaluate_ticker(ticker, hist, benchmark_hist, LEAD_IN_DAYS, FORWARD_DAYS)
        all_rows.extend(rows)
        print(f"  {len(rows)} signal-days recorded")

    if not all_rows:
        print("No data collected across any ticker. Aborting.")
        return

    agg = aggregate_results(all_rows)
    print("\n" + agg.to_string() + "\n")

    report = format_report(agg, run_date, len(TICKERS), len(all_rows))
    out_dir = os.path.join(os.path.dirname(__file__), "eval_results")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, f"{run_date}-signal-accuracy.md")
    with open(out_path, "w") as f:
        f.write(report)
    print(f"Report written to {out_path}")


if __name__ == "__main__":
    main()
```

- [ ] **Step 2: Run the full test suite one more time to confirm nothing broke**

Run: `python3 -m pytest tests/test_eval_signal_accuracy.py -v`
Expected: `10 passed`

- [ ] **Step 3: Run the eval for real**

Run: `python3 scripts/eval_signal_accuracy.py`
Expected: prints a fetch/evaluate line per ticker, then a summary table, then `Report written to .../eval_results/<today>-signal-accuracy.md`. This will take a minute or two (18 tickers + SPY, real network calls).

- [ ] **Step 4: Read the generated report**

Run: `cat scripts/eval_results/*-signal-accuracy.md`

Look at whether strong-buy/buy show a higher mean excess return than sell, and how big the sample sizes and standard deviations are — this is the actual answer to "does the signal have predictive value," and it's worth reading closely rather than skimming the table.

- [ ] **Step 5: Commit the script wiring and the generated report**

```bash
git add backend/scripts/eval_signal_accuracy.py backend/scripts/eval_results/
git commit -m "Signal eval: wire up main(), run against real market data"
```

---

## Self-review notes

- **Spec coverage**: universe (18 tickers + SPY) ✓, 2-year window with 50-day lead-in ✓, 10-day forward window ✓, excess-return-over-benchmark metric ✓, aggregation by signal with N/mean/median/stdev/hit-rate ✓, ordering-is-the-real-test framing in the report ✓, methodology caveat in the report ✓, console + markdown output ✓, standalone re-runnable script not a pytest assertion ✓, reuses actual `services.signals` functions rather than reimplementing ✓.
- **No new dependencies**: pandas confirmed already available transitively via yfinance (same pattern already used in `routers/portfolio.py`).
- **Explicitly out of scope** (per the spec, not addressed here): statistical significance testing, per-ticker/sector benchmarks, any UI surface, changing the signal engine itself.
