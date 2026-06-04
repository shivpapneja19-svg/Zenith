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
