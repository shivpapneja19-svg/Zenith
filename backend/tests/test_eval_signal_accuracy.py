# backend/tests/test_eval_signal_accuracy.py
from scripts.eval_signal_accuracy import _pct_return


def test_pct_return_positive():
    assert _pct_return(entry=100.0, exit=110.0) == 0.10


def test_pct_return_negative():
    assert round(_pct_return(entry=200.0, exit=180.0), 4) == -0.10
