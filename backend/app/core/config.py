from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
        env_prefix="",
    )

    # Application
    app_name: str = "Panelbird"
    app_env: str = "development"
    debug: bool = True

    # Frontend
    next_public_api_url: str = "http://localhost:8000"
    next_public_app_url: str = "http://localhost:3000"

    # Backend
    api_host: str = "0.0.0.0"
    api_port: int = 8000

    # Database
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_user: str = "panelbird"
    postgres_password: str = "changeme_dev_only"
    postgres_db: str = "panelbird"
    database_url: str = "postgresql+asyncpg://panelbird:changeme_dev_only@localhost:5432/panelbird"

    # MongoDB
    mongodb_uri: str = "mongodb://localhost:27017"

    # Auth
    secret_key: str = Field(..., min_length=32)
    session_cookie_name: str = "pb_session"
    session_max_age: int = 2592000  # 30 days
    session_secure: bool = True
    session_samesite: str = "none"

    # Encryption
    encryption_key: str = Field(..., min_length=32, alias="ENCRYPTION_KEY")

    # CORS
    cors_origins: str = "http://localhost:3000"

    # File upload
    max_upload_size: int = 52428800  # 50 MB
    upload_dir: str = "./uploads"

    # Rate limiting
    rate_limit_requests: int = 100
    rate_limit_window: int = 60

    @property
    def cors_origins_list(self) -> list[str]:
        raw = self.cors_origins.strip()
        if raw.startswith("[") and raw.endswith("]"):
            raw = raw[1:-1]
        return [
            origin.strip().strip("'\"").rstrip("/")
            for origin in raw.split(",")
            if origin.strip().strip("'\"").rstrip("/")
        ]

    @property
    def upload_path(self) -> Path:
        path = Path(self.upload_dir)
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()