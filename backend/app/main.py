"""FinTrac API — FastAPI entry point.

Run:   uvicorn backend.app.main:app --reload     (docs at /docs)
"""
import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .db import Base, SessionLocal, engine
from .routers import analysis, auth, cases
from .seed import seed

log = logging.getLogger("fintrac")
_lock = threading.Lock()
_done = False


def init_db() -> None:
    """Create tables and seed the demo once per process (safe to call often)."""
    global _done
    if _done:
        return
    with _lock:
        if not _done:
            Base.metadata.create_all(bind=engine)
            with SessionLocal() as db:
                seed(db)
            _done = True


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.secret_is_default:
        log.warning("SECRET_KEY is the development default; set SECRET_KEY before deploying.")
    init_db()
    yield


app = FastAPI(title="FinTrac API", version="1.0.0", lifespan=lifespan,
              description="Explainable fraud-risk scoring, investigation workflow and scam-link checks. "
                          "Decision support only: it never blocks transactions or accuses anyone.")
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
                   allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def ensure_db(request, call_next):
    init_db()   # serverless hosts may skip lifespan events
    return await call_next(request)


for r in (auth.router, cases.router, analysis.router):
    app.include_router(r)


@app.get("/health", tags=["meta"])
def health():
    return {"status": "ok", "service": "fintrac-api", "version": app.version}
