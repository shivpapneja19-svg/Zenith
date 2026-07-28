# Signal Accuracy Eval — 2026-07-28

Universe: 18 tickers, benchmarked against SPY. 9396 total signal-days evaluated over a 2-year window, each measured on its subsequent 10-trading-day excess return.

| Signal | N | Mean excess | Median excess | Stdev | Hit rate |
|---|---|---|---|---|---|
| strong-buy | 797 | +0.03% | -0.20% | 5.72% | 48% |
| buy | 1292 | -0.49% | -0.44% | 5.19% | 46% |
| hold | 5356 | +0.04% | -0.09% | 5.21% | 49% |
| watch | 304 | +0.13% | -0.31% | 4.21% | 47% |
| sell | 1647 | +0.88% | +0.65% | 5.85% | 55% |

**How to read this:** the real test is whether the rows above are ordered with strong-buy showing the highest mean excess return and sell the lowest, in a sensible progression — not any single number in isolation.

**Methodology caveat:** signals are evaluated on every trading day a stock carried that label, not just the first day a new signal appeared. A multi-day signal streak contributes multiple overlapping, correlated observations (their 10-day forward windows mostly overlap), not that many independent trading opportunities. Read the sample sizes above with that in mind.
