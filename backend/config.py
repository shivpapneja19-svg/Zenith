# backend/config.py
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://zenith:zenith@localhost:5432/zenith"
    anthropic_api_key: str = ""
    alpha_vantage_api_key: str = ""
    finnhub_api_key: str = ""
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:3100"]
    news_refresh_minutes: int = 30
    secret_key: str = "change-me-in-production"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    # False by default so local dev over plain HTTP still gets the cookie —
    # set COOKIE_SECURE=true in production, where the app is served over HTTPS.
    cookie_secure: bool = False
    # Plaid
    plaid_client_id: str = ""
    plaid_secret: str = ""
    plaid_env: str = "sandbox"          # sandbox | development | production
    # AES-256 encryption key for Plaid tokens (32 bytes hex)
    encryption_key: str = ""
    # Google OAuth (Sign in with Google)
    google_client_id: str = ""
    # Stripe billing (dormant until keys are set)
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_price_operator_monthly: str = ""
    stripe_price_operator_yearly: str = ""
    stripe_price_quant_monthly: str = ""
    stripe_price_quant_yearly: str = ""
    frontend_url: str = "http://localhost:3100"


settings = Settings()
