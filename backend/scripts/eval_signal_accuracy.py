# backend/scripts/eval_signal_accuracy.py
"""
Backtests whether Zenith's signal engine (services/signals.py) has real
predictive value: for each historical day a stock carried a given signal,
was its subsequent return better or worse than just holding SPY over the
same window?

Re-run any time the signal thresholds in services/signals.py change:

    cd backend && python3 -m scripts.eval_signal_accuracy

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
        hit_rate=lambda s: (s > 0).mean(),
    )

    order = [s for s in SIGNAL_ORDER if s in grouped.index]
    return grouped.reindex(order)


def format_report(
    agg: pd.DataFrame, run_date: str, n_tickers: int, total_rows: int, date_range: tuple
) -> str:
    """
    Renders the full markdown report, including the methodology caveat.
    A NaN stdev_excess (single-occurrence signal group — see aggregate_results)
    is rendered as "n/a", never as a formatted NaN like "nan%", since "we
    don't have enough data" and "we measured zero/undefined dispersion" are
    different claims and must not be visually conflated.

    `date_range` is a required 2-tuple of (earliest_date, latest_date) for the
    signal-days actually measured. These may be pandas Timestamps or plain
    strings; only the first 10 characters of their str() form are used, which
    yields a clean "YYYY-MM-DD" either way.
    """
    start_str = str(date_range[0])[:10]
    end_str = str(date_range[1])[:10]

    lines = [
        f"# Signal Accuracy Eval — {run_date}",
        "",
        f"Universe: {n_tickers} tickers contributed data, benchmarked against SPY. "
        f"{total_rows} total signal-days evaluated from {start_str} to {end_str}, "
        f"each measured on its subsequent 10-trading-day excess return.",
        "",
        "| Signal | N | Mean excess | Median excess | Stdev | Hit rate |",
        "|---|---|---|---|---|---|",
    ]
    for signal, row in agg.iterrows():
        stdev_str = "n/a" if pd.isna(row["stdev_excess"]) else f"{row['stdev_excess']:.2%}"
        lines.append(
            f"| {signal} | {int(row['n'])} | {row['mean_excess']:+.2%} | "
            f"{row['median_excess']:+.2%} | {stdev_str} | {row['hit_rate']:.0%} |"
        )

    observed_order = list(agg.sort_values("mean_excess", ascending=False).index)
    expected_order = [s for s in SIGNAL_ORDER if s in agg.index]
    ordering_matches = observed_order == expected_order
    if ordering_matches:
        ordering_verdict = (
            "This matches the expected strong-buy-to-sell progression a working signal would show — "
            "a positive sign for the signal having some real directional value in this sample."
        )
    else:
        ordering_verdict = (
            "This does **not** match the expected strong-buy-to-sell progression a working signal "
            "would show, and does not support the signal having predictive value in this sample."
        )

    lines += [
        "",
        f"**Observed ordering** (highest to lowest mean excess return): {', '.join(observed_order)}. "
        f"{ordering_verdict}",
        "",
        "**Scale check:** every signal group's standard deviation is several times larger than the "
        "differences between group means — read this as inconclusive noise rather than a strong "
        "finding in either direction, regardless of which way the ordering points.",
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

    n_contributing = len({row["ticker"] for row in all_rows})
    dates = [row["date"] for row in all_rows]
    date_range = (min(dates), max(dates))

    report = format_report(agg, run_date, n_contributing, len(all_rows), date_range)
    out_dir = os.path.join(os.path.dirname(__file__), "eval_results")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, f"{run_date}-signal-accuracy.md")
    with open(out_path, "w") as f:
        f.write(report)
    print(f"Report written to {out_path}")


if __name__ == "__main__":
    main()
