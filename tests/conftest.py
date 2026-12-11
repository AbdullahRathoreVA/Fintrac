"""Pytest setup — runs before any test module imports the app.

Forces an isolated, offline environment regardless of the developer's .env:
a throw-away database and a long test-only signing key. After the run
it writes artifacts/reports/test_results.json, the source of the report's
test-case table.
"""
import json
import os
import platform
import tempfile
import time
from pathlib import Path

# TEST_DATABASE_URL may point at an empty PostgreSQL database; default is a fresh SQLite file.
os.environ["DATABASE_URL"] = (os.getenv("TEST_DATABASE_URL")
                              or "sqlite:///" + os.path.join(tempfile.mkdtemp(), "fintrac_test.db"))
os.environ["SECRET_KEY"] = "test-only-signing-key-" + "x" * 48
os.environ["CORS_ORIGINS"] = "*"
os.environ["SEED_DEMO"] = "true"

import pytest  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
REPORT = ROOT / "artifacts" / "reports" / "test_results.json"
_results: list[dict] = []
_t0 = time.time()


@pytest.fixture(scope="session")
def client():
    """FastAPI TestClient over the seeded demo database."""
    from fastapi.testclient import TestClient

    from backend.app.main import app
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def tokens(client):
    """Bearer headers for the two seeded demo roles."""
    def login(email, pw):
        r = client.post("/auth/login", json={"email": email, "password": pw})
        return {"Authorization": f"Bearer {r.json()['access_token']}"}
    return {"analyst": login("analyst@fintrac.app", "Analyst@123"),
            "supervisor": login("supervisor@fintrac.app", "Supervisor@123")}


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    rep = (yield).get_result()
    if rep.when == "call" or (rep.when == "setup" and rep.outcome != "passed"):
        doc = (item.function.__doc__ or "").strip().splitlines()
        _results.append(dict(module=item.module.__name__.split(".")[-1], test=item.name,
                             description=doc[0] if doc else "", outcome=rep.outcome,
                             duration_ms=round(rep.duration * 1000, 1)))


def pytest_sessionfinish(session, exitstatus):
    # Only a full, unfiltered run may overwrite the report.
    full = [Path(a).resolve() for a in session.config.args] == [ROOT / "tests"]
    if not _results or not full or session.config.option.keyword or session.config.option.collectonly:
        return
    tests = [dict(id=f"TC-{i:02d}", **r) for i, r in enumerate(_results, 1)]
    totals = {k: sum(t["outcome"] == k for t in tests) for k in ("passed", "failed", "skipped")}
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(dict(
        generated_at=time.strftime("%Y-%m-%d %H:%M:%S"), python=platform.python_version(),
        totals=dict(total=len(tests), **totals,
                    duration_ms=round(sum(t["duration_ms"] for t in tests), 1),
                    wall_seconds=round(time.time() - _t0, 2)),
        tests=tests), indent=2))
