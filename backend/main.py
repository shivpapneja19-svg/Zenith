# backend/main.py
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from config import settings
from database import init_db
from limiter import limiter
from routers import portfolio, market, news, agents, alerts, auth, watchlist, billing, insights
from routers import portfolio_history, plaid as plaid_router
from scheduler import start_scheduler


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    start_scheduler()
    try:
        from services.history import backfill_history
        await backfill_history(days=90)
    except Exception:
        pass
    yield


app = FastAPI(title="Zenith API", version="1.0.0", lifespan=lifespan)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(plaid_router.router, prefix="/api/v1")
app.include_router(portfolio.router, prefix="/api/v1")
app.include_router(market.router, prefix="/api/v1")
app.include_router(news.router, prefix="/api/v1")
app.include_router(agents.router, prefix="/api/v1")
app.include_router(alerts.router, prefix="/api/v1")
app.include_router(portfolio_history.router, prefix="/api/v1")
app.include_router(watchlist.router, prefix="/api/v1")
app.include_router(billing.router, prefix="/api/v1")
app.include_router(insights.router, prefix="/api/v1")


@app.get("/health")
async def health():
    return {"status": "ok"}
