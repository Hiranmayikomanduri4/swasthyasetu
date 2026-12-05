from __future__ import annotations

from pathlib import Path
from typing import List, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    APP_NAME: str = "SwasthyaSetu API"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    SEED_DEMO_DATA: Optional[bool] = None
    SECRET_KEY: str = "swasthyasetu-local-dev-secret-change-in-production-9f8e7d6c"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    # Database: SQLite fallback for zero-config local dev; PostgreSQL/Supabase in production
    DATABASE_URL: str = ""

    # Supabase configuration
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_JWT_SECRET: str = ""
    SUPABASE_STORAGE_BUCKET: str = "report-images"

    # CORS origins (comma-separated)
    ALLOWED_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:4173,http://127.0.0.1:4173"
    )

    # Paths
    MODEL_PATH: str = str(ROOT_DIR / "ml" / "saved_models")
    UPLOAD_DIR: str = str(BACKEND_DIR / "uploads")

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def effective_database_url(self) -> str:
        url = (self.DATABASE_URL or "").strip()
        if not url:
            return f"sqlite:///{(BACKEND_DIR / 'swasthyasetu_dev.db').as_posix()}"
        # Render/Heroku sometimes supply postgres:// which SQLAlchemy 2.x requires as postgresql+psycopg2://
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+psycopg2://", 1)
        if url.startswith("postgresql://") and "+psycopg2" not in url and "+psycopg" not in url:
            return url.replace("postgresql://", "postgresql+psycopg2://", 1)
        return url

    @property
    def is_sqlite(self) -> bool:
        return self.effective_database_url.startswith("sqlite")

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() in {"prod", "production"}

    @property
    def should_seed_demo_data(self) -> bool:
        if self.is_production:
            return False
        if self.SEED_DEMO_DATA is not None:
            return bool(self.SEED_DEMO_DATA)
        return True

    @property
    def supabase_enabled(self) -> bool:
        return bool(self.SUPABASE_URL.strip() and self.SUPABASE_SERVICE_ROLE_KEY.strip())

    @property
    def cors_origins(self) -> List[str]:
        origins = [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]
        return origins or ["http://localhost:5173"]


settings = Settings()
