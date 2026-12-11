"""Settings, all overridable by environment variables (or a .env file).

Swap SQLite for PostgreSQL with one variable:
    DATABASE_URL=postgresql+psycopg://user:pass@host:5432/fintrac
"""
import os
import tempfile
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]
_default_db = (Path(tempfile.gettempdir()) / "fintrac.db" if os.getenv("VERCEL")
               else ROOT / "data" / "fintrac.db")


class Settings(BaseSettings):
    app_name: str = "FinTrac"
    database_url: str = f"sqlite:///{_default_db}"
    secret_key: str = "dev-only-change-me-not-for-production-use"
    jwt_algorithm: str = "HS256"
    token_minutes: int = 60 * 12
    cors_origins: str = "*"
    artifacts_dir: Path = ROOT / "artifacts"
    seed_demo: bool = True
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def secret_is_default(self) -> bool:
        return self.secret_key == "dev-only-change-me-not-for-production-use"


settings = Settings()

if os.getenv("VERCEL") and settings.secret_is_default:
    # Demo fallback when no SECRET_KEY is configured on the serverless host: derive
    # one key per deployment so every instance of that deployment agrees on it.
    # The demo accounts are public anyway; set SECRET_KEY for any real use.
    import hashlib
    _seed = "|".join(os.getenv(k, "") for k in ("VERCEL_PROJECT_ID", "VERCEL_DEPLOYMENT_ID", "VERCEL_URL"))
    settings.secret_key = hashlib.sha256(("fintrac-demo|" + _seed).encode()).hexdigest()
