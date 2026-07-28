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
