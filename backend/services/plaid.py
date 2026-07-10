# backend/services/plaid.py
import binascii
import os
import re
from datetime import datetime, timezone

import plaid
from plaid.api import plaid_api
from plaid.model.country_code import CountryCode
from plaid.model.investments_holdings_get_request import InvestmentsHoldingsGetRequest
from plaid.model.item_public_token_exchange_request import ItemPublicTokenExchangeRequest
from plaid.model.link_token_create_request import LinkTokenCreateRequest
from plaid.model.link_token_create_request_user import LinkTokenCreateRequestUser
from plaid.model.products import Products
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from config import settings


# ─── Encryption ──────────────────────────────────────────────────────────────

def _get_key() -> bytes:
    key_hex = settings.encryption_key
    if not key_hex or len(key_hex) < 64:
        raise ValueError("ENCRYPTION_KEY must be a 32-byte hex string (64 hex chars)")
    return binascii.unhexlify(key_hex[:64])


def encrypt_token(plaintext: str) -> str:
    """AES-256-GCM encrypt. Returns nonce+ciphertext as hex."""
    key = _get_key()
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)
    ct = aesgcm.encrypt(nonce, plaintext.encode(), None)
    return (nonce + ct).hex()


def decrypt_token(hex_blob: str) -> str:
    """Reverse of encrypt_token."""
    key = _get_key()
    aesgcm = AESGCM(key)
    raw = binascii.unhexlify(hex_blob)
    nonce, ct = raw[:12], raw[12:]
    return aesgcm.decrypt(nonce, ct, None).decode()


# ─── Plaid client ─────────────────────────────────────────────────────────────

def _plaid_client() -> plaid_api.PlaidApi:
    env_map = {
        "sandbox": plaid.Environment.Sandbox,
        "production": plaid.Environment.Production,
    }
    configuration = plaid.Configuration(
        host=env_map.get(settings.plaid_env, plaid.Environment.Sandbox),
        api_key={
            "clientId": settings.plaid_client_id,
            "secret": settings.plaid_secret,
        },
    )
    return plaid_api.PlaidApi(plaid.ApiClient(configuration))


# ─── Public API ───────────────────────────────────────────────────────────────

def create_link_token(user_id: int) -> str:
    """Returns a Plaid link_token for the frontend to open Plaid Link."""
    client = _plaid_client()
    req = LinkTokenCreateRequest(
        user=LinkTokenCreateRequestUser(client_user_id=str(user_id)),
        client_name="Zenith",
        products=[Products("investments")],
        country_codes=[CountryCode("US")],
        language="en",
    )
    resp = client.link_token_create(req)
    return resp["link_token"]


def exchange_public_token(public_token: str) -> dict:
    """Exchange a Plaid public_token for a permanent access_token + item_id."""
    client = _plaid_client()
    req = ItemPublicTokenExchangeRequest(public_token=public_token)
    resp = client.item_public_token_exchange(req)
    return {
        "access_token": resp["access_token"],
        "item_id": resp["item_id"],
    }


# Security types we can actually price/chart (Yahoo-resolvable tickers).
# Excludes cash, derivatives (options), and fixed income (CUSIP-style "tickers").
_SYNCABLE_TYPES = {"equity", "etf", "mutual fund", "cryptocurrency"}

# Real exchange tickers: 1-5 letters, optional class/series suffix (BRK.B, BF-B).
_TICKER_RE = re.compile(r"^[A-Z]{1,5}([.\-][A-Z]{1,3})?$")


def fetch_holdings(access_token_enc: str) -> list[dict]:
    """
    Fetch investment holdings from Plaid for a linked broker.
    Returns list of dicts with ticker, shares, value, institution data.
    Skips unchartable securities (cash, options, bonds, 529 portfolios).
    """
    client = _plaid_client()
    access_token = decrypt_token(access_token_enc)
    req = InvestmentsHoldingsGetRequest(access_token=access_token)
    resp = client.investments_holdings_get(req)

    # Build a security_id → ticker map
    securities = {s["security_id"]: s for s in resp["securities"]}

    holdings = []
    for h in resp["holdings"]:
        sec = securities.get(h["security_id"], {})
        sec_type = str(sec.get("type") or "").lower()
        ticker = (sec.get("ticker_symbol") or "").upper().strip()

        # Only import securities we can price: real ticker + supported type
        if sec_type not in _SYNCABLE_TYPES or not _TICKER_RE.match(ticker):
            continue

        # Crypto quotes/charts resolve as e.g. BTC-USD
        if sec_type == "cryptocurrency" and not ticker.endswith("-USD"):
            ticker = f"{ticker}-USD"

        quantity = float(h.get("quantity", 0))
        cost_basis = h.get("cost_basis")
        holdings.append({
            "ticker": ticker,
            "company": sec.get("name", ticker),
            "shares": quantity,
            "value_usd": float(h.get("institution_value", 0)),
            "avg_cost": float(cost_basis) / quantity if cost_basis and quantity else None,
        })

    return holdings
