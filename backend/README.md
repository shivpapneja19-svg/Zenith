# Zenith Backend

## Prerequisites

- Python 3.9+
- PostgreSQL 15 (for production) — tests use SQLite in-memory, no PostgreSQL needed for development

## Setup

```bash
# 1. Create and activate virtualenv
python3 -m venv .venv && source .venv/bin/activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Copy env file and fill in API keys
cp .env.example .env
# Edit .env and add:
#   ANTHROPIC_API_KEY=sk-ant-...
#   ALPHA_VANTAGE_API_KEY=...
#   FINNHUB_API_KEY=...

# 4. (Production only) Create PostgreSQL databases
# createdb zenith
# createdb zenith_test

# 5. Seed initial data (requires DATABASE_URL in .env pointing to a running PostgreSQL)
# python seed.py

# 6. Start dev server
uvicorn main:app --reload --port 8000
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | /health | Health check |
| GET | /api/v1/portfolio/positions | Live positions with prices |
| GET | /api/v1/portfolio/brokers | Connected broker accounts |
| GET | /api/v1/market/prices | Current prices for all holdings |
| GET | /api/v1/market/metrics | Portfolio metrics (value, return, cash) |
| GET | /api/v1/news | Latest market news with macro vectors |
| POST | /api/v1/agents/chat | Streaming Claude AI analyst (text/plain stream) |

## Running Tests

```bash
pytest tests/ -v
```

Tests use SQLite in-memory — no database setup required.

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| DATABASE_URL | Yes (prod) | PostgreSQL connection string |
| ANTHROPIC_API_KEY | No | Enables AI analyst chat |
| ALPHA_VANTAGE_API_KEY | No | Enables live price data |
| FINNHUB_API_KEY | No | Enables news feed |
| CORS_ORIGINS | No | Comma-separated allowed origins (default: localhost:3000) |
| NEWS_REFRESH_MINUTES | No | News scheduler interval (default: 30) |
