"""Idempotent demo seed: analyst accounts + the synthetic demo dataset.

Alerts are raised for every test-period transaction whose score crosses the
"medium" threshold (the 100-reviews/day operating point).
"""
import pandas as pd
from sqlalchemy import insert, select
from sqlalchemy.orm import Session

from .config import settings
from .db import Alert, AlertEvent, Customer, Transaction, User
from .security import hash_password
from .services.scoring import band

DEMO_USERS = [("analyst@fintrac.app", "Ayesha Khan", "analyst", "Analyst@123"),
              ("supervisor@fintrac.app", "Dr. Supervisor", "supervisor", "Supervisor@123")]


def seed(db: Session) -> None:
    if not db.scalar(select(User.id).limit(1)):
        for email, name, role, pw in DEMO_USERS:
            db.add(User(email=email, name=name, role=role, password_hash=hash_password(pw)))
        db.commit()
    if not settings.seed_demo or db.scalar(select(Transaction.id).limit(1)):
        return
    df = pd.read_csv(settings.artifacts_dir / "data" / "demo_transactions.csv.gz",
                     parse_dates=["ts", "account_opened"])
    cust = df.drop_duplicates("customer_id")
    db.execute(insert(Customer), [dict(id=r.customer_id, home_city=r.home_city,
                                       account_opened=r.account_opened.to_pydatetime())
                                  for r in cust.itertuples()])
    nan = lambda v: None if pd.isna(v) else float(v)  # noqa: E731
    rows = [dict(id=r.txn_id, customer_id=r.customer_id, ts=r.ts.to_pydatetime(), merchant_id=r.merchant_id,
                 category=r.category, channel=r.channel, amount=float(r.amount), device_id=r.device_id,
                 city=r.city, payee_id="" if pd.isna(r.payee_id) else r.payee_id, score=nan(r.score),
                 risk=nan(r.risk), anomaly_pct=nan(r.anomaly_pct), label_synthetic=int(r.is_fraud))
            for r in df.itertuples()]
    for i in range(0, len(rows), 5000):
        db.execute(insert(Transaction), rows[i:i + 5000])
    flagged = df[df.score.notna()]
    for r in flagged.itertuples():
        b = band(float(r.score))
        if b:
            a = Alert(txn_id=r.txn_id, band=b, created_at=r.ts.to_pydatetime(), updated_at=r.ts.to_pydatetime())
            a.events.append(AlertEvent(action="created", detail=f"Model score crossed the {b} threshold",
                                       at=r.ts.to_pydatetime()))
            db.add(a)
    db.commit()
