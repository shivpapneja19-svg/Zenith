# Zenith Backend Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the FastAPI + PostgreSQL backend that serves real market data, portfolio positions, and Claude AI agent responses to the Zenith Next.js frontend.

**Architecture:** A Python FastAPI app lives in `backend/` at the repo root. It connects to PostgreSQL via SQLAlchemy async, pulls live prices from Alpha Vantage, news from Finnhub, and exposes a `/api/v1` REST + WebSocket surface that the Next.js frontend calls. Claude agents are invoked server-side via the Anthropic SDK and stream responses back to the frontend.

**Tech Stack:** Python 3.11+, FastAPI, SQLAlchemy 2.x (async), asyncpg, PostgreSQL 15, Alembic, Anthropic SDK, httpx, APScheduler, pytest + pytest-asyncio, python-dotenv

---

## File Structure

```
backend/
├── main.py                         # FastAPI app factory, lifespan, CORS
├── config.py                       # Settings from env vars (pydantic-settings)
├── database.py                     # Async engine + session factory
├── models/
│   ├── __init__.py
│   ├── position.py                 # Position ORM model
│   ├── broker.py                   # Broker ORM model
│   └── news.py                     # NewsItem ORM model
├── schemas/
│   ├── __init__.py
│   ├── position.py                 # Pydantic response schemas
│   ├── broker.py
│   ├── market.py                   # Price + metrics schemas
│   └── news.py
├── routers/
│   ├── __init__.py
│   ├── portfolio.py                # GET /portfolio, /portfolio/positions
│   ├── market.py                   # GET /market/prices, /market/metrics
│   ├── news.py                     # GET /news
│   └── agents.py                   # POST /agents/chat (streaming)
├── services/
│   ├── __init__.py
│   ├── alpha_vantage.py            # Alpha Vantage price fetching
│   ├── finnhub.py                  # Finnhub news fetching
│   └── claude_agent.py             # Anthropic SDK agent wrapper
├── scheduler.py                    # APScheduler jobs (news refresh, price cache)
├── alembic/
│   ├── env.py
│   └── versions/
│       └── 001_initial_schema.py
├── tests/
│   ├── conftest.py                 # pytest fixtures: test DB, app client
│   ├── test_portfolio.py
│   ├── test_market.py
│   ├── test_news.py
│   └── test_agents.py
├── .env.example
├── requirements.txt
└── README.md
```

**Frontend changes (after backend is live):**
```
app/
└── lib/
    └── api.ts                      # Typed fetch helpers replacing mock.ts imports
```

---

## Task 1: Project Scaffold + Config

**Files:**
- Create: `backend/requirements.txt`
- Create: `backend/config.py`
- Create: `backend/.env.example`
- Create: `backend/main.py`

- [ ] **Step 1: Create requirements.txt**

```
fastapi==0.115.0
uvicorn[standard]==0.30.6
sqlalchemy[asyncio]==2.0.35
asyncpg==0.29.0
alembic==1.13.2
pydantic-settings==2.4.0
anthropic==0.34.2
httpx==0.27.2
apscheduler==3.10.4
python-dotenv==1.0.1
pytest==8.3.3
pytest-asyncio==0.24.0
httpx==0.27.2
```

- [ ] **Step 2: Create backend/config.py**

```python
# backend/config.py
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://zenith:zenith@localhost:5432/zenith"
    anthropic_api_key: str = ""
    alpha_vantage_api_key: str = ""
    finnhub_api_key: str = ""
    cors_origins: list[str] = ["http://localhost:3000"]
    news_refresh_minutes: int = 30


settings = Settings()
```

- [ ] **Step 3: Create backend/.env.example**

```
DATABASE_URL=postgresql+asyncpg://zenith:zenith@localhost:5432/zenith
ANTHROPIC_API_KEY=sk-ant-...
ALPHA_VANTAGE_API_KEY=...
FINNHUB_API_KEY=...
CORS_ORIGINS=["http://localhost:3000"]
NEWS_REFRESH_MINUTES=30
```

- [ ] **Step 4: Create backend/main.py**

```python
# backend/main.py
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from database import init_db
from routers import portfolio, market, news, agents


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(title="Zenith API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(portfolio.router, prefix="/api/v1")
app.include_router(market.router, prefix="/api/v1")
app.include_router(news.router, prefix="/api/v1")
app.include_router(agents.router, prefix="/api/v1")


@app.get("/health")
async def health():
    return {"status": "ok"}
```

- [ ] **Step 5: Install dependencies**

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

Expected: all packages install without errors.

- [ ] **Step 6: Commit**

```bash
git add backend/
git commit -m "feat(backend): scaffold FastAPI project with config and CORS"
```

---

## Task 2: Database + ORM Models

**Files:**
- Create: `backend/database.py`
- Create: `backend/models/position.py`
- Create: `backend/models/broker.py`
- Create: `backend/models/news.py`
- Create: `backend/models/__init__.py`

- [ ] **Step 1: Create backend/database.py**

```python
# backend/database.py
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from config import settings

engine = create_async_engine(settings.database_url, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_db() -> AsyncSession:
    async with AsyncSessionLocal() as session:
        yield session
```

- [ ] **Step 2: Create backend/models/broker.py**

```python
# backend/models/broker.py
from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column
from database import Base


class Broker(Base):
    __tablename__ = "brokers"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(64), unique=True)
    accounts_label: Mapped[str] = mapped_column(String(64))
    value_usd: Mapped[float] = mapped_column(default=0.0)
```

- [ ] **Step 3: Create backend/models/position.py**

```python
# backend/models/position.py
from sqlalchemy import String, Float, Integer
from sqlalchemy.orm import Mapped, mapped_column
from database import Base


class Position(Base):
    __tablename__ = "positions"

    id: Mapped[int] = mapped_column(primary_key=True)
    ticker: Mapped[str] = mapped_column(String(16), unique=True, index=True)
    company: Mapped[str] = mapped_column(String(128))
    shares: Mapped[int] = mapped_column(Integer)
    color: Mapped[str] = mapped_column(String(16), default="#4a9eff")
```

- [ ] **Step 4: Create backend/models/news.py**

```python
# backend/models/news.py
from datetime import datetime
from sqlalchemy import String, DateTime
from sqlalchemy.orm import Mapped, mapped_column
from database import Base


class NewsItem(Base):
    __tablename__ = "news_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    ticker: Mapped[str] = mapped_column(String(16), index=True)
    headline: Mapped[str] = mapped_column(String(512))
    source: Mapped[str] = mapped_column(String(128))
    impact: Mapped[str] = mapped_column(String(16), default="low")
    macro_vector: Mapped[str] = mapped_column(String(16), default="neutral")
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    url: Mapped[str] = mapped_column(String(512), default="")
```

- [ ] **Step 5: Create backend/models/__init__.py**

```python
from .broker import Broker
from .position import Position
from .news import NewsItem

__all__ = ["Broker", "Position", "NewsItem"]
```

- [ ] **Step 6: Write test for DB init**

Create `backend/tests/conftest.py`:

```python
# backend/tests/conftest.py
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from database import Base, get_db
from main import app

TEST_DATABASE_URL = "postgresql+asyncpg://zenith:zenith@localhost:5432/zenith_test"

test_engine = create_async_engine(TEST_DATABASE_URL)
TestSessionLocal = async_sessionmaker(test_engine, expire_on_commit=False)


@pytest_asyncio.fixture(autouse=True)
async def setup_db():
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def db_session():
    async with TestSessionLocal() as session:
        yield session


@pytest_asyncio.fixture
async def client(db_session):
    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()
```

Create `backend/tests/test_portfolio.py`:

```python
# backend/tests/test_portfolio.py
import pytest


@pytest.mark.asyncio
async def test_health(client):
    resp = await client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
```

- [ ] **Step 7: Run test — verify it passes**

```bash
cd backend && source .venv/bin/activate
createdb zenith_test  # run once
pytest tests/test_portfolio.py::test_health -v
```

Expected: `PASSED`

- [ ] **Step 8: Commit**

```bash
git add backend/
git commit -m "feat(backend): add async DB, ORM models, and test fixtures"
```

---

## Task 3: Portfolio Router

**Files:**
- Create: `backend/schemas/position.py`
- Create: `backend/schemas/broker.py`
- Create: `backend/schemas/__init__.py`
- Create: `backend/routers/portfolio.py`
- Modify: `backend/tests/test_portfolio.py`

- [ ] **Step 1: Create backend/schemas/position.py**

```python
# backend/schemas/position.py
from pydantic import BaseModel


class PositionOut(BaseModel):
    ticker: str
    company: str
    shares: int
    value: str          # formatted: "$101,496"
    allocation: float   # 0–100
    day_change: float
    color: str

    model_config = {"from_attributes": True}
```

- [ ] **Step 2: Create backend/schemas/broker.py**

```python
# backend/schemas/broker.py
from pydantic import BaseModel


class BrokerOut(BaseModel):
    name: str
    accounts_label: str
    value: str          # formatted: "$184,320"

    model_config = {"from_attributes": True}
```

- [ ] **Step 3: Create backend/schemas/__init__.py**

```python
from .position import PositionOut
from .broker import BrokerOut

__all__ = ["PositionOut", "BrokerOut"]
```

- [ ] **Step 4: Create backend/routers/portfolio.py**

```python
# backend/routers/portfolio.py
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Position, Broker
from schemas import PositionOut, BrokerOut
from services.alpha_vantage import get_quote

router = APIRouter(tags=["portfolio"])


@router.get("/portfolio/positions", response_model=list[PositionOut])
async def list_positions(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Position))
    positions = result.scalars().all()
    out = []
    for pos in positions:
        quote = await get_quote(pos.ticker)
        price = quote.get("price", 0.0)
        value = pos.shares * price
        total = sum(p.shares * (await get_quote(p.ticker)).get("price", 0.0)
                    for p in positions)
        allocation = (value / total * 100) if total else 0.0
        out.append(PositionOut(
            ticker=pos.ticker,
            company=pos.company,
            shares=pos.shares,
            value=f"${value:,.0f}",
            allocation=round(allocation, 1),
            day_change=quote.get("day_change_pct", 0.0),
            color=pos.color,
        ))
    return out


@router.get("/portfolio/brokers", response_model=list[BrokerOut])
async def list_brokers(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Broker))
    brokers = result.scalars().all()
    return [
        BrokerOut(
            name=b.name,
            accounts_label=b.accounts_label,
            value=f"${b.value_usd:,.0f}",
        )
        for b in brokers
    ]
```

- [ ] **Step 5: Write failing test**

Add to `backend/tests/test_portfolio.py`:

```python
@pytest.mark.asyncio
async def test_positions_empty(client):
    resp = await client.get("/api/v1/portfolio/positions")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_brokers_empty(client):
    resp = await client.get("/api/v1/portfolio/brokers")
    assert resp.status_code == 200
    assert resp.json() == []
```

- [ ] **Step 6: Create stub routers so app loads**

Create `backend/routers/__init__.py`:
```python
```

Create stub `backend/routers/market.py`:
```python
from fastapi import APIRouter
router = APIRouter(tags=["market"])
```

Create stub `backend/routers/news.py`:
```python
from fastapi import APIRouter
router = APIRouter(tags=["news"])
```

Create stub `backend/routers/agents.py`:
```python
from fastapi import APIRouter
router = APIRouter(tags=["agents"])
```

- [ ] **Step 7: Run tests**

```bash
pytest tests/test_portfolio.py -v
```

Expected: all 3 tests `PASSED`

- [ ] **Step 8: Commit**

```bash
git add backend/
git commit -m "feat(backend): portfolio positions and brokers endpoints"
```

---

## Task 4: Alpha Vantage Market Data Service

**Files:**
- Create: `backend/services/alpha_vantage.py`
- Create: `backend/services/__init__.py`
- Create: `backend/tests/test_market.py`
- Create: `backend/routers/market.py` (full)
- Create: `backend/schemas/market.py`

- [ ] **Step 1: Create backend/services/alpha_vantage.py**

```python
# backend/services/alpha_vantage.py
import httpx
from config import settings

BASE_URL = "https://www.alphavantage.co/query"

# In-memory cache: {ticker: {price, day_change_pct, fetched_at}}
_cache: dict[str, dict] = {}


async def get_quote(ticker: str) -> dict:
    """Return {price, day_change_pct} for a ticker. Falls back to 0.0 on error."""
    import time
    cached = _cache.get(ticker)
    if cached and time.time() - cached["fetched_at"] < 60:
        return cached

    if not settings.alpha_vantage_api_key:
        return {"price": 0.0, "day_change_pct": 0.0}

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(BASE_URL, params={
                "function": "GLOBAL_QUOTE",
                "symbol": ticker,
                "apikey": settings.alpha_vantage_api_key,
            })
            resp.raise_for_status()
            data = resp.json().get("Global Quote", {})
            result = {
                "price": float(data.get("05. price", 0)),
                "day_change_pct": float(data.get("10. change percent", "0%").replace("%", "")),
                "fetched_at": time.time(),
            }
            _cache[ticker] = result
            return result
    except Exception:
        return {"price": 0.0, "day_change_pct": 0.0}


async def get_batch_quotes(tickers: list[str]) -> dict[str, dict]:
    """Fetch quotes for multiple tickers concurrently."""
    import asyncio
    results = await asyncio.gather(*[get_quote(t) for t in tickers])
    return dict(zip(tickers, results))
```

- [ ] **Step 2: Create backend/services/__init__.py**

```python
```

- [ ] **Step 3: Create backend/schemas/market.py**

```python
# backend/schemas/market.py
from pydantic import BaseModel


class MetricOut(BaseModel):
    label: str
    value: str
    change: str
    direction: str   # "up" | "down" | "neutral"


class PriceOut(BaseModel):
    ticker: str
    price: float
    day_change_pct: float
```

- [ ] **Step 4: Create backend/routers/market.py (full)**

```python
# backend/routers/market.py
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Position
from schemas.market import MetricOut, PriceOut
from services.alpha_vantage import get_batch_quotes

router = APIRouter(tags=["market"])


@router.get("/market/prices", response_model=list[PriceOut])
async def get_prices(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Position))
    tickers = [p.ticker for p in result.scalars().all()]
    quotes = await get_batch_quotes(tickers)
    return [
        PriceOut(ticker=t, price=q["price"], day_change_pct=q["day_change_pct"])
        for t, q in quotes.items()
    ]


@router.get("/market/metrics", response_model=list[MetricOut])
async def get_metrics(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Position))
    positions = result.scalars().all()
    tickers = [p.ticker for p in positions]
    quotes = await get_batch_quotes(tickers)

    total = sum(p.shares * quotes.get(p.ticker, {}).get("price", 0.0) for p in positions)
    day_gain = sum(
        p.shares * quotes.get(p.ticker, {}).get("price", 0.0)
        * quotes.get(p.ticker, {}).get("day_change_pct", 0.0) / 100
        for p in positions
    )
    day_pct = (day_gain / (total - day_gain) * 100) if (total - day_gain) else 0.0

    direction = lambda v: "up" if v > 0 else "down" if v < 0 else "neutral"

    return [
        MetricOut(label="Total Value",    value=f"${total:,.0f}",
                  change=f"+${day_gain:,.0f} today",   direction=direction(day_gain)),
        MetricOut(label="Day Return",     value=f"${day_gain:+,.0f}",
                  change=f"{day_pct:+.2f}% vs yesterday", direction=direction(day_gain)),
        MetricOut(label="Cash Available", value="$12,400",
                  change="across all accounts",        direction="neutral"),
    ]
```

- [ ] **Step 5: Write and run test**

Create `backend/tests/test_market.py`:

```python
# backend/tests/test_market.py
import pytest


@pytest.mark.asyncio
async def test_prices_empty(client):
    resp = await client.get("/api/v1/market/prices")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_metrics_empty(client):
    resp = await client.get("/api/v1/market/metrics")
    assert resp.status_code == 200
    assert len(resp.json()) == 3  # always returns 3 metric cards
```

```bash
pytest tests/test_market.py -v
```

Expected: 2 tests `PASSED`

- [ ] **Step 6: Commit**

```bash
git add backend/
git commit -m "feat(backend): Alpha Vantage market data service + market router"
```

---

## Task 5: Finnhub News Service

**Files:**
- Create: `backend/services/finnhub.py`
- Create: `backend/routers/news.py` (full)
- Create: `backend/schemas/news.py`
- Create: `backend/tests/test_news.py`
- Create: `backend/scheduler.py`

- [ ] **Step 1: Create backend/services/finnhub.py**

```python
# backend/services/finnhub.py
from datetime import datetime, timedelta
import httpx
from config import settings

BASE_URL = "https://finnhub.io/api/v1"

MACRO_VECTOR_KEYWORDS = {
    "hawkish": ["rate hike", "inflation", "tightening", "fed raises", "above target"],
    "dovish":  ["rate cut", "easing", "dovish", "stimulus", "fed cuts"],
    "risk-on": ["earnings beat", "revenue surge", "upgrade", "bull", "rally"],
    "risk-off": ["selloff", "recession", "geopolitical", "war", "downgrade", "miss"],
}

IMPACT_KEYWORDS = {
    "high": ["earnings", "beat", "miss", "fed", "rate", "acquisition", "merger"],
    "medium": ["upgrade", "downgrade", "guidance", "launch", "partnership"],
}


def _classify_vector(headline: str) -> str:
    h = headline.lower()
    for vector, keywords in MACRO_VECTOR_KEYWORDS.items():
        if any(k in h for k in keywords):
            return vector
    return "neutral"


def _classify_impact(headline: str) -> str:
    h = headline.lower()
    for impact, keywords in IMPACT_KEYWORDS.items():
        if any(k in h for k in keywords):
            return impact
    return "low"


async def fetch_news(ticker: str, days_back: int = 3) -> list[dict]:
    """Fetch recent news for a ticker from Finnhub."""
    if not settings.finnhub_api_key:
        return []

    to_date = datetime.utcnow()
    from_date = to_date - timedelta(days=days_back)

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(f"{BASE_URL}/company-news", params={
                "symbol": ticker,
                "from": from_date.strftime("%Y-%m-%d"),
                "to": to_date.strftime("%Y-%m-%d"),
                "token": settings.finnhub_api_key,
            })
            resp.raise_for_status()
            items = resp.json()[:5]  # cap at 5 per ticker
            return [
                {
                    "ticker": ticker,
                    "headline": item.get("headline", ""),
                    "source": item.get("source", ""),
                    "impact": _classify_impact(item.get("headline", "")),
                    "macro_vector": _classify_vector(item.get("headline", "")),
                    "url": item.get("url", ""),
                }
                for item in items
                if item.get("headline")
            ]
    except Exception:
        return []
```

- [ ] **Step 2: Create backend/schemas/news.py**

```python
# backend/schemas/news.py
from pydantic import BaseModel


class NewsItemOut(BaseModel):
    id: int
    ticker: str
    headline: str
    source: str
    impact: str
    macro_vector: str
    ago: str
    affected_tickers: list[str] = []

    model_config = {"from_attributes": True}
```

- [ ] **Step 3: Create backend/routers/news.py (full)**

```python
# backend/routers/news.py
from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import NewsItem
from schemas.news import NewsItemOut

router = APIRouter(tags=["news"])

AFFECTED_MAP = {
    "hawkish":  ["AAPL", "AMZN", "GOOGL", "META"],
    "dovish":   ["NVDA", "MSFT", "TSLA"],
    "risk-on":  ["NVDA", "MSFT", "AMZN"],
    "risk-off": ["TSLA", "META"],
    "neutral":  [],
}


def _ago(dt: datetime) -> str:
    diff = datetime.now(timezone.utc) - dt.replace(tzinfo=timezone.utc)
    minutes = int(diff.total_seconds() / 60)
    if minutes < 60:
        return f"{minutes} min ago"
    hours = minutes // 60
    return f"{hours} hr ago"


@router.get("/news", response_model=list[NewsItemOut])
async def get_news(db: AsyncSession = Depends(get_db), limit: int = 10):
    result = await db.execute(
        select(NewsItem).order_by(desc(NewsItem.fetched_at)).limit(limit)
    )
    items = result.scalars().all()
    return [
        NewsItemOut(
            id=item.id,
            ticker=item.ticker,
            headline=item.headline,
            source=item.source,
            impact=item.impact,
            macro_vector=item.macro_vector,
            ago=_ago(item.fetched_at),
            affected_tickers=AFFECTED_MAP.get(item.macro_vector, []),
        )
        for item in items
    ]
```

- [ ] **Step 4: Create backend/scheduler.py**

```python
# backend/scheduler.py
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import AsyncSessionLocal
from models import NewsItem, Position
from services.finnhub import fetch_news

scheduler = AsyncIOScheduler()


async def refresh_news():
    """Fetch news for all tracked tickers and upsert into DB."""
    async with AsyncSessionLocal() as db:
        from sqlalchemy import select
        result = await db.execute(select(Position))
        tickers = [p.ticker for p in result.scalars().all()]

        for ticker in tickers:
            articles = await fetch_news(ticker)
            for article in articles:
                item = NewsItem(
                    ticker=article["ticker"],
                    headline=article["headline"],
                    source=article["source"],
                    impact=article["impact"],
                    macro_vector=article["macro_vector"],
                    url=article["url"],
                )
                db.add(item)
        await db.commit()


def start_scheduler():
    scheduler.add_job(
        refresh_news,
        "interval",
        minutes=settings.news_refresh_minutes,
        id="news_refresh",
        replace_existing=True,
    )
    scheduler.start()
```

Update `backend/main.py` to start the scheduler:

```python
# backend/main.py  (update lifespan only)
from scheduler import start_scheduler

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    start_scheduler()
    yield
```

- [ ] **Step 5: Write and run test**

Create `backend/tests/test_news.py`:

```python
# backend/tests/test_news.py
import pytest
from datetime import datetime
from models import NewsItem


@pytest.mark.asyncio
async def test_news_empty(client):
    resp = await client.get("/api/v1/news")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_news_returns_items(client, db_session):
    item = NewsItem(
        ticker="NVDA",
        headline="NVIDIA beats earnings by 12%",
        source="Reuters",
        impact="high",
        macro_vector="risk-on",
        fetched_at=datetime.utcnow(),
    )
    db_session.add(item)
    await db_session.commit()

    resp = await client.get("/api/v1/news")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 1
    assert data[0]["ticker"] == "NVDA"
    assert data[0]["impact"] == "high"
    assert data[0]["macro_vector"] == "risk-on"
    assert "ago" in data[0]
```

```bash
pytest tests/test_news.py -v
```

Expected: 2 tests `PASSED`

- [ ] **Step 6: Commit**

```bash
git add backend/
git commit -m "feat(backend): Finnhub news service, scheduler, news router"
```

---

## Task 6: Claude Agent Router (Streaming)

**Files:**
- Create: `backend/services/claude_agent.py`
- Create: `backend/routers/agents.py` (full)
- Create: `backend/tests/test_agents.py`

- [ ] **Step 1: Create backend/services/claude_agent.py**

```python
# backend/services/claude_agent.py
from typing import AsyncIterator
import anthropic
from config import settings

SYSTEM_PROMPT = """You are Zenith AI Analyst — a portfolio intelligence system for serious active traders.

You have access to the user's live portfolio positions, market data, regime state, and macro context.
Your role includes:
- Portfolio Analyst: analyze holdings, allocation, risk, rebalancing
- Market Researcher: explain market movements, macro events, sector trends
- Valuation Expert: DCF, P/E, PEG, comparable analysis on request
- Signal Explainer: explain why a signal fired, what factors drove it, historical reliability

Always be direct, specific, and quantitative. Never be vague.
When discussing signals, always mention: factors that fired, historical reliability %, confidence interval.
When discussing macro, always state the dominant vector (hawkish/dovish/risk-on/risk-off) and which positions it affects.
"""

client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)


async def stream_agent_response(
    message: str,
    portfolio_context: str = "",
) -> AsyncIterator[str]:
    """Stream a Claude response token by token."""
    context = f"\n\nCurrent portfolio context:\n{portfolio_context}" if portfolio_context else ""

    async with client.messages.stream(
        model="claude-opus-4-5",
        max_tokens=1024,
        system=SYSTEM_PROMPT + context,
        messages=[{"role": "user", "content": message}],
    ) as stream:
        async for text in stream.text_stream:
            yield text
```

- [ ] **Step 2: Create backend/routers/agents.py (full)**

```python
# backend/routers/agents.py
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Position
from services.alpha_vantage import get_batch_quotes
from services.claude_agent import stream_agent_response

router = APIRouter(tags=["agents"])


class ChatRequest(BaseModel):
    message: str


@router.post("/agents/chat")
async def chat(req: ChatRequest, db: AsyncSession = Depends(get_db)):
    # Build portfolio context string for Claude
    result = await db.execute(select(Position))
    positions = result.scalars().all()
    tickers = [p.ticker for p in positions]
    quotes = await get_batch_quotes(tickers)

    lines = [f"{p.ticker} ({p.company}): {p.shares} shares @ ${quotes.get(p.ticker, {}).get('price', 0):.2f}, "
             f"day change {quotes.get(p.ticker, {}).get('day_change_pct', 0):+.2f}%"
             for p in positions]
    portfolio_context = "\n".join(lines)

    async def generate():
        async for chunk in stream_agent_response(req.message, portfolio_context):
            yield chunk

    return StreamingResponse(generate(), media_type="text/plain")
```

- [ ] **Step 3: Write test**

Create `backend/tests/test_agents.py`:

```python
# backend/tests/test_agents.py
import pytest
from unittest.mock import AsyncMock, patch


@pytest.mark.asyncio
async def test_chat_returns_stream(client):
    async def mock_stream(message, portfolio_context=""):
        for chunk in ["Hello", " trader", "."]:
            yield chunk

    with patch("routers.agents.stream_agent_response", side_effect=mock_stream):
        resp = await client.post("/api/v1/agents/chat", json={"message": "How is my portfolio?"})
        assert resp.status_code == 200
        assert "Hello" in resp.text
```

- [ ] **Step 4: Run test**

```bash
pytest tests/test_agents.py -v
```

Expected: `PASSED`

- [ ] **Step 5: Commit**

```bash
git add backend/
git commit -m "feat(backend): Claude agent streaming chat endpoint"
```

---

## Task 7: Seed Data + Local Dev Setup

**Files:**
- Create: `backend/seed.py`
- Create: `backend/README.md`

- [ ] **Step 1: Create backend/seed.py**

```python
# backend/seed.py
"""Run once to populate DB with initial positions and brokers."""
import asyncio
from database import init_db, AsyncSessionLocal
from models import Position, Broker


POSITIONS = [
    Position(ticker="NVDA",  company="NVIDIA Corp",    shares=24,  color="#4a9eff"),
    Position(ticker="AAPL",  company="Apple Inc",       shares=118, color="#00d4aa"),
    Position(ticker="MSFT",  company="Microsoft Corp",  shares=85,  color="#a78bfa"),
    Position(ticker="TSLA",  company="Tesla Inc",       shares=65,  color="#f59e0b"),
    Position(ticker="AMZN",  company="Amazon.com Inc",  shares=42,  color="#ec4899"),
    Position(ticker="GOOGL", company="Alphabet Inc",    shares=28,  color="#6366f1"),
    Position(ticker="META",  company="Meta Platforms",  shares=12,  color="#14b8a6"),
]

BROKERS = [
    Broker(name="Fidelity",  accounts_label="2 accounts", value_usd=184320),
    Broker(name="Robinhood", accounts_label="1 account",  value_usd=88001),
    Broker(name="Schwab",    accounts_label="IRA",        value_usd=12400),
]


async def seed():
    await init_db()
    async with AsyncSessionLocal() as db:
        for obj in POSITIONS + BROKERS:
            db.add(obj)
        await db.commit()
    print("Seeded positions and brokers.")


if __name__ == "__main__":
    asyncio.run(seed())
```

- [ ] **Step 2: Create backend/README.md**

```markdown
# Zenith Backend

## Setup

```bash
# 1. Create and activate virtualenv
python3 -m venv .venv && source .venv/bin/activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Create PostgreSQL databases
createdb zenith
createdb zenith_test

# 4. Copy env file and fill in API keys
cp .env.example .env

# 5. Seed initial data
python seed.py

# 6. Start dev server
uvicorn main:app --reload --port 8000
```

## API
- GET  /health
- GET  /api/v1/portfolio/positions
- GET  /api/v1/portfolio/brokers
- GET  /api/v1/market/prices
- GET  /api/v1/market/metrics
- GET  /api/v1/news
- POST /api/v1/agents/chat  (streaming)

## Tests
```bash
pytest tests/ -v
```
```

- [ ] **Step 3: Run full test suite**

```bash
pytest tests/ -v
```

Expected: all tests `PASSED`

- [ ] **Step 4: Commit**

```bash
git add backend/
git commit -m "feat(backend): seed script and dev setup docs"
```

---

## Task 8: Frontend API Client (Replace mock.ts)

**Files:**
- Create: `app/lib/api.ts`
- Modify: `components/BrokersStrip.tsx` — import from api.ts
- Modify: `components/MetricsRow.tsx` — import from api.ts
- Modify: `components/PositionsTable.tsx` — import from api.ts
- Modify: `components/NewsFeed.tsx` — import from api.ts

- [ ] **Step 1: Create app/lib/api.ts**

```typescript
// app/lib/api.ts
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1"

export async function fetchPositions() {
  const res = await fetch(`${BASE}/portfolio/positions`, { next: { revalidate: 30 } })
  if (!res.ok) throw new Error("Failed to fetch positions")
  return res.json()
}

export async function fetchBrokers() {
  const res = await fetch(`${BASE}/portfolio/brokers`, { next: { revalidate: 60 } })
  if (!res.ok) throw new Error("Failed to fetch brokers")
  return res.json()
}

export async function fetchMetrics() {
  const res = await fetch(`${BASE}/market/metrics`, { next: { revalidate: 30 } })
  if (!res.ok) throw new Error("Failed to fetch metrics")
  return res.json()
}

export async function fetchNews() {
  const res = await fetch(`${BASE}/news`, { next: { revalidate: 300 } })
  if (!res.ok) throw new Error("Failed to fetch news")
  return res.json()
}

export async function* streamChat(message: string): AsyncGenerator<string> {
  const res = await fetch(`${BASE}/agents/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  })
  if (!res.ok || !res.body) throw new Error("Chat failed")
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    yield decoder.decode(value)
  }
}
```

- [ ] **Step 2: Add NEXT_PUBLIC_API_URL to frontend .env.local**

```bash
echo 'NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1' >> /Users/shiv/Downloads/zenith/.env.local
```

- [ ] **Step 3: Update PositionsTable.tsx to fetch live data**

Replace the top of `components/PositionsTable.tsx`:

```typescript
// Remove: import { POSITIONS, type Position } from '@/data/mock'
// Add:
'use client'
import { useEffect, useState } from 'react'
import { fetchPositions } from '@/app/lib/api'
import type { Position } from '@/data/mock'
```

Replace `export default function PositionsTable()` body opening:

```typescript
export default function PositionsTable() {
  const [positions, setPositions] = useState<Position[]>([])

  useEffect(() => {
    fetchPositions().then(setPositions).catch(console.error)
  }, [])
```

Replace all `{POSITIONS.map` with `{positions.map`

- [ ] **Step 4: Update NewsFeed.tsx to fetch live data**

Replace top of `components/NewsFeed.tsx`:

```typescript
// Remove: import { NEWS } from '@/data/mock'
// Add:
'use client'
import { useEffect, useState } from 'react'
import { fetchNews } from '@/app/lib/api'
```

Add state inside component:

```typescript
export default function NewsFeed() {
  const [news, setNews] = useState<any[]>([])
  useEffect(() => {
    fetchNews().then(setNews).catch(console.error)
  }, [])
```

Replace `{NEWS.map` with `{news.map`

- [ ] **Step 5: Verify frontend builds**

```bash
cd /Users/shiv/Downloads/zenith && npm run build
```

Expected: `✓ Compiled successfully`

- [ ] **Step 6: Commit**

```bash
git add app/lib/api.ts components/ .env.local
git commit -m "feat(frontend): replace mock.ts with live API client"
```
