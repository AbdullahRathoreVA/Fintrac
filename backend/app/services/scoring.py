"""Risk scoring and explanations on top of the exported models."""
from __future__ import annotations

import json
import math
from functools import lru_cache

import numpy as np
import pandas as pd
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from fintrac.engine.models import GradientBoostedTrees, IsolationForestModel, Isotonic, LogisticModel
from fintrac.features import online_features
from fintrac.schema import FEATURES

from ..config import settings
from ..db import Customer, Transaction

DISCLAIMER = ("These factors show what moved the model's score. They are statistical "
              "associations in the data, not proof that anyone committed fraud.")


@lru_cache(maxsize=1)
def models() -> dict:
    d = settings.artifacts_dir / "models"
    load = lambda n: json.loads((d / n).read_text())  # noqa: E731
    meta = load("meta.json")
    return dict(gbm=GradientBoostedTrees(load("xgb.json")), ifo=IsolationForestModel(load("iforest.json")),
                lr=LogisticModel(load("logreg.json")), cal=Isotonic(meta["calibration"]), meta=meta)


def band(score: float) -> str | None:
    t = models()["meta"]["thresholds"]
    for name in ("critical", "high", "medium"):
        if score >= t[name]:
            return name
    return None


def score_vector(x: np.ndarray) -> dict:
    m = models()
    raw = float(m["gbm"].predict_proba(x)[0])
    pct = float(np.clip(np.searchsorted(m["meta"]["anomaly_percentiles"], -m["ifo"].score_samples(x)[0]), 0, 100))
    return dict(score=raw, risk=float(m["cal"](raw)), band=band(raw), anomaly_pct=pct,
                baseline_lr=float(m["lr"].predict_proba(x)[0]))


def _fmt(feat: str, v: float) -> str:
    if feat == "amount_log":
        return f"PKR {math.expm1(v):,.0f}"
    if feat == "amount_sum_24h_log":
        return f"PKR {math.expm1(v):,.0f}"
    if feat == "amount_z":
        return f"{v:+.1f} SD from usual"
    if feat == "mins_since_prev_log":
        mins = math.expm1(v)
        return f"{mins:,.0f} min" if mins < 120 else f"{mins / 60:,.1f} h" if mins < 2880 else f"{mins / 1440:,.0f} days"
    if feat == "account_age_days_log":
        return f"{math.expm1(v):,.0f} days"
    if feat == "hour":
        return f"{int(v):02d}:00"
    if feat.startswith(("new_", "is_", "ch_", "cat_")):
        return "Yes" if v >= 0.5 else "No"
    return f"{v:g}"


def explain(x: np.ndarray, top: int = 6) -> dict:
    m = models()
    phi, expected = m["gbm"].shap(x[0])
    labels, typical = m["meta"]["labels"], m["meta"]["feature_median_legit"]
    order = np.argsort(-np.abs(phi))
    factors = []
    for i in order[: top * 2]:
        if abs(phi[i]) < 0.05 or len(factors) >= top:
            continue
        f = FEATURES[i]
        factors.append(dict(feature=f, label=labels[f], value=_fmt(f, x[0][i]),
                            typical=_fmt(f, typical[i]), impact=round(float(phi[i]), 3),
                            direction="raises" if phi[i] > 0 else "lowers"))
    lr_c = m["lr"].contributions(x[0])
    baseline = [dict(feature=FEATURES[i], label=labels[FEATURES[i]], impact=round(float(lr_c[i]), 3))
                for i in np.argsort(-np.abs(lr_c))[:5]]
    return dict(method="TreeSHAP (exact) on XGBoost log-odds", expected_log_odds=round(expected, 3),
                factors=factors, baseline_factors=baseline, disclaimer=DISCLAIMER)


def _before(ts, txn_id):
    """Rows strictly earlier in (ts, txn_id) order: the ordering build_features uses."""
    return or_(Transaction.ts < ts, and_(Transaction.ts == ts, Transaction.id < txn_id))


def history_frame(db: Session, customer_id: str, ts, txn_id: str) -> pd.DataFrame:
    rows = db.execute(select(Transaction).where(Transaction.customer_id == customer_id, _before(ts, txn_id))
                      .order_by(Transaction.ts, Transaction.id)).scalars()
    cust = db.get(Customer, customer_id)
    return pd.DataFrame([dict(txn_id=t.id, ts=t.ts, merchant_id=t.merchant_id, category=t.category,
                              channel=t.channel, amount=t.amount, device_id=t.device_id, city=t.city,
                              payee_id=t.payee_id or "", account_opened=cust.account_opened)
                         for t in rows],
                        columns=["txn_id", "ts", "merchant_id", "category", "channel", "amount",
                                 "device_id", "city", "payee_id", "account_opened"])


def features_for(db: Session, t: dict) -> np.ndarray:
    """Online features: same code path as training, history from the database."""
    prior = _before(t["ts"], t["txn_id"])
    hist = history_frame(db, t["customer_id"], t["ts"], t["txn_id"])
    dev = db.scalar(select(func.count(func.distinct(Transaction.customer_id))).where(
        Transaction.device_id == t["device_id"], prior,
        Transaction.customer_id != t["customer_id"])) or 0
    pay = 0
    if t.get("payee_id"):
        pay = db.scalar(select(func.count(func.distinct(Transaction.customer_id))).where(
            Transaction.payee_id == t["payee_id"], prior,
            Transaction.customer_id != t["customer_id"])) or 0
    cust = db.get(Customer, t["customer_id"])
    row = {**t, "account_opened": cust.account_opened, "payee_id": t.get("payee_id") or ""}
    return online_features(row, hist, dev, pay).to_numpy()[None, :]


def txn_dict(t: Transaction) -> dict:
    return dict(txn_id=t.id, customer_id=t.customer_id, ts=t.ts, merchant_id=t.merchant_id,
                category=t.category, channel=t.channel, amount=t.amount, device_id=t.device_id,
                city=t.city, payee_id=t.payee_id or "")
