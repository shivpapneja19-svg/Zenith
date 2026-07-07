# backend/routers/billing.py
"""
Stripe subscription billing. Fully coded but dormant until Stripe keys are
added to .env — endpoints return 503 with a clear message when unconfigured.

Flow:
  1. Frontend POSTs /billing/checkout {plan, interval} with a JWT
  2. We create a Stripe Checkout session (7-day trial) and return its URL
  3. User pays on Stripe's hosted page
  4. Stripe calls /billing/webhook → we set user.subscription_tier
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import get_db
from deps import get_current_user
from models import User

router = APIRouter(prefix="/billing", tags=["billing"])

TRIAL_DAYS = 7

# plan/interval → env-configured Stripe Price ID
def _price_id(plan: str, interval: str) -> str | None:
    return {
        ("operator", "monthly"): settings.stripe_price_operator_monthly,
        ("operator", "yearly"): settings.stripe_price_operator_yearly,
        ("quant", "monthly"): settings.stripe_price_quant_monthly,
        ("quant", "yearly"): settings.stripe_price_quant_yearly,
    }.get((plan, interval)) or None


def _stripe():
    if not settings.stripe_secret_key:
        raise HTTPException(status_code=503, detail="Billing is not configured yet")
    import stripe  # lazy: server runs fine without the package until keys exist
    stripe.api_key = settings.stripe_secret_key
    return stripe


class CheckoutRequest(BaseModel):
    plan: str          # operator | quant
    interval: str      # monthly | yearly


class CheckoutResponse(BaseModel):
    url: str


@router.post("/checkout", response_model=CheckoutResponse)
async def create_checkout(
    body: CheckoutRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if body.plan not in ("operator", "quant") or body.interval not in ("monthly", "yearly"):
        raise HTTPException(status_code=400, detail="Invalid plan or interval")

    stripe = _stripe()
    price_id = _price_id(body.plan, body.interval)
    if not price_id:
        raise HTTPException(status_code=503, detail="Billing is not configured yet")

    # Reuse the Stripe customer if this user has one
    if not current_user.stripe_customer_id:
        customer = stripe.Customer.create(
            email=current_user.email,
            name=current_user.full_name or None,
            metadata={"zenith_user_id": str(current_user.id)},
        )
        current_user.stripe_customer_id = customer.id
        await db.commit()

    session = stripe.checkout.Session.create(
        customer=current_user.stripe_customer_id,
        mode="subscription",
        line_items=[{"price": price_id, "quantity": 1}],
        subscription_data={
            "trial_period_days": TRIAL_DAYS,
            "metadata": {"zenith_user_id": str(current_user.id), "plan": body.plan},
        },
        success_url=f"{settings.frontend_url}/billing/success",
        cancel_url=f"{settings.frontend_url}/pricing",
        metadata={"zenith_user_id": str(current_user.id), "plan": body.plan},
    )
    return CheckoutResponse(url=session.url)


@router.post("/webhook")
async def stripe_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    stripe = _stripe()
    payload = await request.body()
    sig = request.headers.get("stripe-signature", "")

    try:
        event = stripe.Webhook.construct_event(
            payload, sig, settings.stripe_webhook_secret
        )
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    data = event["data"]["object"]

    async def _set_tier(user_id: int, tier: str):
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if user:
            user.subscription_tier = tier
            await db.commit()

    if event["type"] == "checkout.session.completed":
        meta = data.get("metadata") or {}
        if meta.get("zenith_user_id"):
            await _set_tier(int(meta["zenith_user_id"]), meta.get("plan", "operator"))

    elif event["type"] in ("customer.subscription.deleted", "customer.subscription.paused"):
        meta = (data.get("metadata") or {})
        if meta.get("zenith_user_id"):
            await _set_tier(int(meta["zenith_user_id"]), "free")

    return {"received": True}


@router.get("/portal")
async def customer_portal(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Link to Stripe's hosted portal: manage card, cancel, view invoices."""
    stripe = _stripe()
    if not current_user.stripe_customer_id:
        raise HTTPException(status_code=400, detail="No billing account yet")
    session = stripe.billing_portal.Session.create(
        customer=current_user.stripe_customer_id,
        return_url=f"{settings.frontend_url}/settings",
    )
    return {"url": session.url}
