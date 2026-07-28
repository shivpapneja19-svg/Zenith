# backend/tests/test_eval_signal_accuracy.py
import pandas as pd

from scripts.eval_signal_accuracy import _pct_return, evaluate_ticker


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
