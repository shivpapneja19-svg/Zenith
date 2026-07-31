# backend/routers/auth.py
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from limiter import limiter

from database import get_db
from deps import get_current_user
from models import User, RefreshToken
import httpx

from schemas.auth import GoogleAuthRequest, LoginRequest, RegisterRequest, TokenResponse, UserOut
from services.auth import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    refresh_token_expiry,
    verify_password,
)
from config import settings

router = APIRouter(prefix="/auth", tags=["auth"])

_COOKIE = "zenith_refresh"
_COOKIE_OPTS = dict(
    httponly=True,
    samesite="lax",
    secure=settings.cookie_secure,  # set COOKIE_SECURE=true in production (HTTPS)
    max_age=settings.refresh_token_expire_days * 86400,
    path="/api/v1/auth",
)


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/hour")
async def register(request: Request, body: RegisterRequest, response: Response, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(User).where(User.email == body.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        full_name=body.full_name,
    )
    db.add(user)
    await db.flush()  # get user.id before commit

    raw_rt, hashed_rt = generate_refresh_token()
    db.add(RefreshToken(
        token_hash=hashed_rt,
        user_id=user.id,
        expires_at=refresh_token_expiry(),
        created_at=datetime.now(timezone.utc),
    ))
    await db.commit()

    response.set_cookie(_COOKIE, raw_rt, **_COOKIE_OPTS)
    return TokenResponse(access_token=create_access_token(user.id, user.email))


@router.post("/login", response_model=TokenResponse)
@limiter.limit("10/minute")
async def login(request: Request, body: LoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    if not user or not user.password_hash:
        # No password on file (OAuth-only account) or unknown email
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    raw_rt, hashed_rt = generate_refresh_token()
    db.add(RefreshToken(
        token_hash=hashed_rt,
        user_id=user.id,
        expires_at=refresh_token_expiry(),
        created_at=datetime.now(timezone.utc),
    ))
    await db.commit()

    response.set_cookie(_COOKIE, raw_rt, **_COOKIE_OPTS)
    return TokenResponse(access_token=create_access_token(user.id, user.email))


@router.post("/google", response_model=TokenResponse)
@limiter.limit("10/minute")
async def google_auth(
    request: Request,
    body: GoogleAuthRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    """
    Sign in / sign up with Google. Verifies the Google ID token, then
    finds or creates the matching Zenith account and issues the same
    JWT + rotating refresh cookie as password login.
    """
    if not settings.google_client_id:
        raise HTTPException(status_code=503, detail="Google sign-in not configured")

    # Verify the token with Google
    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": body.credential},
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid Google token")
    info = resp.json()

    # The token must be issued for OUR client id and carry a verified email
    if info.get("aud") != settings.google_client_id:
        raise HTTPException(status_code=401, detail="Google token audience mismatch")
    if info.get("email_verified") not in ("true", True):
        raise HTTPException(status_code=401, detail="Google email not verified")

    email = info["email"].lower()
    full_name = info.get("name", "")

    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if user is None:
        user = User(
            email=email,
            password_hash="",          # OAuth-only: no password login
            full_name=full_name,
            auth_provider="google",
        )
        db.add(user)
        await db.flush()
    elif not user.full_name and full_name:
        user.full_name = full_name

    raw_rt, hashed_rt = generate_refresh_token()
    db.add(RefreshToken(
        token_hash=hashed_rt,
        user_id=user.id,
        expires_at=refresh_token_expiry(),
        created_at=datetime.now(timezone.utc),
    ))
    await db.commit()

    response.set_cookie(_COOKIE, raw_rt, **_COOKIE_OPTS)
    return TokenResponse(access_token=create_access_token(user.id, user.email))


@router.post("/refresh", response_model=TokenResponse)
async def refresh(
    response: Response,
    db: AsyncSession = Depends(get_db),
    zenith_refresh: Optional[str] = Cookie(default=None),
):
    if not zenith_refresh:
        raise HTTPException(status_code=401, detail="No refresh token")

    token_hash = hash_refresh_token(zenith_refresh)
    result = await db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    )
    rt = result.scalar_one_or_none()

    if not rt or rt.revoked or rt.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Refresh token invalid or expired")

    # Rotate: revoke old, issue new
    rt.revoked = True
    raw_new, hashed_new = generate_refresh_token()
    db.add(RefreshToken(
        token_hash=hashed_new,
        user_id=rt.user_id,
        expires_at=refresh_token_expiry(),
        created_at=datetime.now(timezone.utc),
    ))
    await db.commit()

    user_result = await db.execute(select(User).where(User.id == rt.user_id))
    user = user_result.scalar_one()

    response.set_cookie(_COOKIE, raw_new, **_COOKIE_OPTS)
    return TokenResponse(access_token=create_access_token(user.id, user.email))


@router.post("/logout")
async def logout(
    response: Response,
    db: AsyncSession = Depends(get_db),
    zenith_refresh: Optional[str] = Cookie(default=None),
):
    if zenith_refresh:
        token_hash = hash_refresh_token(zenith_refresh)
        result = await db.execute(
            select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        )
        rt = result.scalar_one_or_none()
        if rt:
            rt.revoked = True
            await db.commit()
    response.delete_cookie(_COOKIE, path="/api/v1/auth")
    return {"detail": "Logged out"}


@router.get("/me", response_model=UserOut)
async def me(current_user: User = Depends(get_current_user)):
    return current_user
