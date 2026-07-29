# backend/tests/test_eval_signal_accuracy.py
import math
from unittest.mock import MagicMock, patch

import pandas as pd

import scripts.eval_signal_accuracy as eval_signal_accuracy
from scripts.eval_signal_accuracy import (
    _pct_return,
    aggregate_results,
    evaluate_ticker,
    fetch_history,
    format_report,
)


def test_pct_return_positive():
    assert _pct_return(entry=100.0, exit=110.0) == 0.10


def test_pct_return_negative():
    assert round(_pct_return(entry=200.0, exit=180.0), 4) == -0.10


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


def test_evaluate_ticker_ignores_future_volumes():
    """
    A volume spike placed *after* the evaluated day must not be visible to
    the volume-surge calculation used for that day's signal.

    NOTE on why this doesn't just compare `signal` the way the Close-based
    lookahead test does: `_derive_signal`'s "signal" category (see
    services/signals.py) is chosen entirely from rsi/momentum/above_sma —
    none of its branches key off `vol_surge` at all (only `signalStrength`
    and the narrative text do, and those aren't in evaluate_ticker's return
    dict). Concretely:

        _derive_signal(rsi=55.0, momentum=2.0, above_sma=True, vol_surge=False)["signal"]
        _derive_signal(rsi=55.0, momentum=2.0, above_sma=True, vol_surge=True)["signal"]

    both return "hold" — confirmed empirically. So a test that only asserts
    `rows_a[0]["signal"] == rows_b[0]["signal"]` after perturbing Volume
    would pass trivially regardless of whether evaluate_ticker slices
    `volumes` correctly, which would defeat the purpose of this test.
    Instead, this test wraps `_volume_surge` with a mock to capture the
    exact list it was called with for the boundary day and asserts that
    list excludes the future spike.
    """
    n = 80
    lead_in = 50
    forward = 10
    # Spike volume starting the day *after* the boundary day (index lead_in),
    # mirroring the Close-based test's crash_start = lead_in + 1.
    spike_start = lead_in + 1

    hist = _flat_history(n)
    hist.loc[hist.index[spike_start:], "Volume"] = 50_000_000.0
    bench = _flat_history(n)

    real_volume_surge = eval_signal_accuracy._volume_surge
    with patch("scripts.eval_signal_accuracy._volume_surge", wraps=real_volume_surge) as mock_volume_surge:
        evaluate_ticker("TEST", hist, bench, lead_in, forward)

    # The first recorded call corresponds to d == lead_in, the boundary day.
    volumes_at_boundary = list(mock_volume_surge.call_args_list[0].args[0])
    assert len(volumes_at_boundary) == lead_in + 1
    # Every value up to and including the boundary day must be the
    # pre-spike volume — none of the future 50M spike should be visible.
    assert all(v == 1_000_000.0 for v in volumes_at_boundary)


def test_evaluate_ticker_skips_rows_with_benchmark_date_gap():
    """
    If the benchmark history is missing a date that a row needs (as its
    entry or exit date), that row must be silently skipped rather than
    computed against missing data or raising — while neighboring rows,
    which don't depend on the missing date, are unaffected.
    """
    n = 80
    lead_in = 50
    forward = 10
    hist = _flat_history(n)
    bench = _flat_history(n)

    # Index 55 falls within the range of entry dates evaluated (50..69) but
    # is never used as an exit date (exit dates start at 50 + forward = 60),
    # so dropping it should remove exactly one row: the one for d == 55.
    missing_idx = 55
    missing_date = bench.index[missing_idx]
    bench = bench.drop(bench.index[missing_idx])

    rows = evaluate_ticker("TEST", hist, bench, lead_in, forward)

    dates_present = [r["date"] for r in rows]
    assert missing_date not in dates_present
    # Neighboring days, which don't touch the missing benchmark date, are
    # still present.
    assert hist.index[missing_idx - 1] in dates_present
    assert hist.index[missing_idx + 1] in dates_present
    # Exactly one row is missing relative to the normal full count.
    assert len(rows) == (n - forward - lead_in) - 1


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


def test_aggregate_results_single_occurrence_stdev_is_nan_not_zero():
    """
    A single-occurrence signal group has no meaningful dispersion measure —
    "we don't have enough data" must not silently become "we measured zero
    variance," which would misleadingly read as high consistency.
    """
    rows = [
        {"ticker": "A", "date": "2024-01-01", "signal": "watch", "excess_return": 0.02},
    ]
    agg = aggregate_results(rows)
    assert math.isnan(agg.loc["watch", "stdev_excess"])


def test_format_report_includes_methodology_caveat_and_table():
    rows = [
        {"ticker": "A", "date": "2024-01-01", "signal": "strong-buy", "excess_return": 0.05},
        {"ticker": "A", "date": "2024-01-02", "signal": "sell", "excess_return": -0.02},
    ]
    agg = aggregate_results(rows)

    report = format_report(
        agg, run_date="2026-07-26", n_tickers=18, total_rows=2,
        date_range=("2024-01-01", "2024-01-02"),
    )

    assert "2026-07-26" in report
    assert "18" in report
    assert "strong-buy" in report
    assert "overlapping" in report.lower()  # the methodology caveat, not implied silently
    assert "SPY" in report


def test_format_report_handles_nan_stdev_as_n_slash_a():
    """
    A single-occurrence signal group has NaN stdev_excess (see Task 4 —
    this is intentional, not a bug: undefined dispersion must never be
    displayed as "0.00%", which would misleadingly read as high
    consistency). The report must render this as a plain "n/a", not a
    formatted NaN like "nan%".
    """
    rows = [
        {"ticker": "A", "date": "2024-01-01", "signal": "watch", "excess_return": 0.02},
    ]
    agg = aggregate_results(rows)

    report = format_report(
        agg, run_date="2026-07-26", n_tickers=18, total_rows=1,
        date_range=("2024-01-01", "2024-01-01"),
    )

    assert "n/a" in report
    assert "nan" not in report.lower().replace("n/a", "")  # no raw "NaN"/"nan%" leaking through


def test_format_report_states_ordering_verdict():
    """
    A reader skimming the table shouldn't have to do the strong-buy-vs-sell
    comparison themselves — the report must say in words whether the
    observed ordering supports or contradicts the signal having value.
    """
    # sell has the HIGHEST mean excess return here — an inverted ordering,
    # the opposite of what a working signal would show.
    rows = [
        {"ticker": "A", "date": "2024-01-01", "signal": "strong-buy", "excess_return": -0.01},
        {"ticker": "A", "date": "2024-01-02", "signal": "sell", "excess_return": 0.03},
    ]
    agg = aggregate_results(rows)

    report = format_report(agg, run_date="2026-07-26", n_tickers=1, total_rows=2, date_range=("2024-01-01", "2024-01-02"))

    assert "does **not** match" in report
    assert "sell, strong-buy" in report  # observed order, highest excess return first
