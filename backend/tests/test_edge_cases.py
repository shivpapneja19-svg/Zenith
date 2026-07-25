# backend/tests/test_edge_cases.py
"""
Exhaustive/cosmetic-tier edge cases: malformed input, unicode, and extreme
values that a realistic-usage QA pass wouldn't hit but a hostile or careless
client will.
"""


async def test_watchlist_rejects_unicode_homoglyph_ticker(paid_client):
    """
    str.isalnum() accepts far more than ASCII letters/digits — fullwidth
    Latin, superscripts, Roman numerals, and mathematical digit variants all
    pass. A "ticker" like fullwidth AAPL looks identical in most UIs to the
    real AAPL but is a different string, never matches a real quote, and
    permanently shows a dead watchlist row.
    """
    resp = await paid_client.post("/api/v1/watchlist", json={"ticker": "ＡＡＰＬ"})
    assert resp.status_code == 400, f"expected rejection, got {resp.status_code}: {resp.text}"


async def test_alert_rule_rejects_ticker_over_column_length(paid_client):
    """
    AlertRule.ticker is String(16). SQLite (dev/test) doesn't enforce
    VARCHAR length, so this silently succeeds locally — but Postgres
    (production, per the deploy checklist) raises a hard DataError on
    insert. Without app-level validation, this is a 500 that only appears
    after the prod database migration, not before.
    """
    resp = await paid_client.post(
        "/api/v1/alerts/rules",
        json={"ticker": "A" * 32, "rule_type": "price_above", "threshold": 100},
    )
    assert resp.status_code == 400, f"expected rejection, got {resp.status_code}: {resp.text}"


async def test_alert_rule_rejects_negative_threshold(paid_client):
    resp = await paid_client.post(
        "/api/v1/alerts/rules",
        json={"ticker": "AAPL", "rule_type": "price_above", "threshold": -50},
    )
    assert resp.status_code == 400, f"expected rejection, got {resp.status_code}: {resp.text}"


async def test_register_rejects_empty_email_local_part(client):
    resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "not-an-email", "password": "longenoughpassword"},
    )
    assert resp.status_code == 422


async def test_register_short_password_rejected(client):
    resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "shortpw@test.app", "password": "abc123"},
    )
    assert resp.status_code == 422
