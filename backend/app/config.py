from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path

class Settings(BaseSettings):
    azure_storage_account_url: str | None = None
    azure_avatar_container: str = "avatars"
    pghost: str
    pguser: str
    pgport: int
    pgdatabase: str
    pgpassword: str
    pgsslmode: str = "require"
    cors_origins: str = (
        "http://localhost:5173,"
        "http://127.0.0.1:5173,"
        "http://127.0.0.1:8000"
    )
    secret_key: str
    access_token_expire_minutes: int = 60

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

settings = Settings()