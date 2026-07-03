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
    # Plaid
    plaid_client_id: str = ""
    plaid_secret: str = ""
    plaid_env: str = "sandbox"          # sandbox | development | production
    # AES-256 encryption key for Plaid tokens (32 bytes hex)
    encryption_key: str = ""
    # Google OAuth (Sign in with Google)
    google_client_id: str = ""


settings = Settings()
