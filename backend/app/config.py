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
    # No SECRET_KEY configured on the serverless host: use a random per-instance
    # key (kept in /tmp next to the demo database, which is per-instance too).
    import secrets
    _key = Path(tempfile.gettempdir()) / "fintrac_secret"
    if not _key.exists():
        _key.write_text(secrets.token_urlsafe(48))
    settings.secret_key = _key.read_text().strip()
