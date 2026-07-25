# backend/tests/test_portfolio.py
import pytest
from types import SimpleNamespace
from unittest.mock import patch

from models import Position, LinkedBroker


@pytest.mark.asyncio
async def test_health(client):
    resp = await client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_positions_requires_auth(client):
    resp = await client.get("/api/v1/portfolio/positions")
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_positions_empty(paid_client):
    resp = await paid_client.get("/api/v1/portfolio/positions")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_brokers_empty(paid_client):
    resp = await paid_client.get("/api/v1/portfolio/brokers")
    assert resp.status_code == 200
    assert resp.json() == []


# ─── Regression: brokers page showed $0 total linked value ───────────────────
# 2026-07-15: /portfolio/brokers returned a hardcoded value="—" placeholder
# that was never implemented — every linked broker showed $0 regardless of
# actual holdings. Positions now carry linked_broker_id so value is computed
# per broker from real holdings, not stubbed.

@pytest.mark.asyncio
async def test_brokers_report_real_value(paid_client, paid_user, db_session):
    broker = LinkedBroker(
        user_id=paid_user.id, institution_id="ins_1", institution_name="Tartan Bank",
        access_token_enc="enc", item_id="item_1",
    )
    db_session.add(broker)
    await db_session.flush()
    db_session.add(Position(
        user_id=paid_user.id, linked_broker_id=broker.id,
        ticker="AAA", company="Equity Co", shares=10,
    ))
    await db_session.commit()

    with patch("routers.portfolio.get_batch_quotes", side_effect=_mock_quotes):
        resp = await paid_client.get("/api/v1/portfolio/brokers")

    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 1
    assert data[0]["name"] == "Tartan Bank"
    assert data[0]["value"] == "$1,000"  # 10 shares * $100 mock price
    assert data[0]["accounts_label"] == "1 holding"


@pytest.mark.asyncio
async def test_brokers_unattributed_positions_excluded(paid_client, paid_user, db_session):
    """A manually-added position (no linked_broker_id) must not inflate any
    broker's reported value — only holdings that actually synced from it count."""
    broker = LinkedBroker(
        user_id=paid_user.id, institution_id="ins_1", institution_name="Tartan Bank",
        access_token_enc="enc", item_id="item_1",
    )
    db_session.add(broker)
    await db_session.flush()
    db_session.add(Position(user_id=paid_user.id, ticker="MANUAL", company="Manual Co", shares=99))
    await db_session.commit()

    with patch("routers.portfolio.get_batch_quotes", side_effect=_mock_quotes):
        resp = await paid_client.get("/api/v1/portfolio/brokers")

    data = resp.json()
    assert data[0]["value"] == "$0"
    assert data[0]["accounts_label"] == "0 holdings"


# ─── Regression: fractional shares (Plaid crypto holdings) ───────────────────
# 2026-07-15: PositionOut declared shares:int, but Plaid syncs fractional
# quantities (e.g. 0.00293644 BTC). Pydantic raised mid-response, the
# connection aborted (net::ERR_FAILED), and the frontend fell back to the
# "connect a broker" empty state for users with fully synced portfolios.

async def _mock_quotes(tickers):
    return {t: {"price": 100.0, "day_change_pct": 1.0} for t in tickers}


async def _mock_signals(tickers):
    return {t: {} for t in tickers}


@pytest.mark.asyncio
async def test_positions_fractional_shares(paid_client, paid_user, db_session):
    db_session.add(Position(
        user_id=paid_user.id, ticker="BTC-USD", company="Bitcoin",
        shares=0.00293644,
    ))
    await db_session.commit()

    with patch("routers.portfolio.get_batch_quotes", side_effect=_mock_quotes), \
         patch("routers.portfolio.get_batch_signals", side_effect=_mock_signals):
        resp = await paid_client.get("/api/v1/portfolio/positions")

    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 1
    assert data[0]["ticker"] == "BTC-USD"
    assert data[0]["shares"] == pytest.approx(0.00293644)


# ─── Regression: trend chart across mixed trading calendars ──────────────────
# 2026-07-15: /portfolio/trend summed holdings by exact-timestamp match.
# Crypto (24/7), equities (market hours), and mutual funds (daily) almost
# never share timestamps, so most points held only one holding's value —
# rendering a sawtooth and understating net worth (showed $191 vs $10,948).
# Every point must reflect ALL holdings via forward-fill.

def _chart_points(rows):
    return [SimpleNamespace(t=t, c=c) for t, c in rows]


@pytest.mark.asyncio
async def test_trend_merges_mixed_calendars(paid_client, paid_user, db_session):
    db_session.add_all([
        # Equity: ticks at :30 during market hours only
        Position(user_id=paid_user.id, ticker="AAA", company="Equity Co", shares=10),
        # Crypto: ticks on the hour, 24/7
        Position(user_id=paid_user.id, ticker="BBB-USD", company="Coin", shares=2),
    ])
    await db_session.commit()

    charts = {
        "AAA": _chart_points([
            ("2026-07-01T10:30:00", 100.0),
            ("2026-07-01T11:30:00", 110.0),
        ]),
        "BBB-USD": _chart_points([
            ("2026-07-01T10:00:00", 50.0),
            ("2026-07-01T11:00:00", 60.0),
            ("2026-07-01T12:00:00", 70.0),
        ]),
    }

    def fake_fetch(ticker, period, interval):
        return charts[ticker]

    with patch("routers.portfolio._fetch_chart_sync", side_effect=fake_fetch):
        resp = await paid_client.get("/api/v1/portfolio/trend?period=1mo")

    assert resp.status_code == 200
    data = resp.json()
    values = [p["v"] for p in data["points"]]

    # 5 distinct timestamps merged; every point = equity value + crypto value
    # (ffill between ticks, bfill before a holding's first tick):
    #   10:00 → 10*100 (bfill) + 2*50  = 1100
    #   10:30 → 10*100          + 2*50  (ffill) = 1100
    #   11:00 → 10*100 (ffill)  + 2*60  = 1120
    #   11:30 → 10*110          + 2*60  (ffill) = 1220
    #   12:00 → 10*110 (ffill)  + 2*70  = 1240
    assert values == [1100.0, 1100.0, 1120.0, 1220.0, 1240.0]

    # The old bug's signature: points collapsing to a single holding's value.
    # No merged point may ever dip below the smallest single-holding minimum
    # combined with the other's minimum.
    assert min(values) >= 10 * 100 + 2 * 50

    assert data["start_value"] == 1100.0
    assert data["end_value"] == 1240.0


@pytest.mark.asyncio
async def test_trend_empty_portfolio(paid_client):
    resp = await paid_client.get("/api/v1/portfolio/trend?period=1mo")
    assert resp.status_code == 200
    assert resp.json()["points"] == []
