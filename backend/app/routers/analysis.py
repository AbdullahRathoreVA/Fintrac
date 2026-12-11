"""Live scoring, scenario simulator, scam-link checker and model/data cards."""
import json
import re
import uuid
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from fintrac.links import check_message, check_url
from fintrac.schema import CATEGORIES, CHANNELS, CITIES

from ..config import settings
from ..db import Alert, AlertEvent, Customer, LinkCheck, Transaction, User, get_db
from ..security import current_user, optional_user
from ..services.scoring import explain, features_for, score_vector

router = APIRouter(tags=["analysis"])


class ScoreIn(BaseModel):
    customer_id: str
    amount: float = Field(gt=0, le=50_000_000)
    category: str
    channel: str | None = None
    device_id: str | None = None
    city: str | None = None
    payee_id: str | None = None
    merchant_id: str | None = None
    ts: datetime | None = None
    minutes_after_last: float = Field(30, ge=0, le=60 * 24 * 60)
    persist: bool = False


@router.get("/customers")
def customers(limit: int = Query(40, ge=1, le=200), db: Session = Depends(get_db), _: User = Depends(current_user)):
    rows = db.execute(select(Transaction.customer_id, func.count(), func.max(Transaction.ts))
                      .group_by(Transaction.customer_id).order_by(func.count().desc()).limit(limit)).all()
    out = []
    for cid, n, last in rows:
        c = db.get(Customer, cid)
        dev = db.scalar(select(Transaction.device_id).where(Transaction.customer_id == cid)
                        .group_by(Transaction.device_id).order_by(func.count().desc()).limit(1))
        out.append(dict(id=cid, home_city=c.home_city, transactions=n, last_ts=last, main_device=dev))
    return dict(customers=out, categories=list(CATEGORIES), channels=CHANNELS, cities=CITIES)


@router.post("/score")
def score(body: ScoreIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    cust = db.get(Customer, body.customer_id)
    if not cust:
        raise HTTPException(404, "Unknown customer")
    if body.category not in CATEGORIES:
        raise HTTPException(422, "Unknown category")
    last = db.execute(select(Transaction).where(Transaction.customer_id == cust.id)
                      .order_by(Transaction.ts.desc()).limit(1)).scalar()
    ts = body.ts or ((last.ts if last else datetime(2026, 5, 1)) + timedelta(minutes=body.minutes_after_last))
    t = dict(txn_id="S" + uuid.uuid4().hex[:10].upper(), customer_id=cust.id, ts=ts,
             merchant_id=body.merchant_id or f"M{sum(map(ord, body.category)) % 600:04d}",
             category=body.category, channel=body.channel or CATEGORIES[body.category][1],
             amount=body.amount, device_id=body.device_id or (last.device_id if last else "D-NEW"),
             city=body.city or cust.home_city,
             payee_id=(body.payee_id or "") if body.category == "p2p_transfer" else "")
    x = features_for(db, t)
    s = score_vector(x)
    alert_id = None
    if body.persist:
        db.add(Transaction(id=t["txn_id"], customer_id=t["customer_id"], ts=ts, merchant_id=t["merchant_id"],
                           category=t["category"], channel=t["channel"], amount=t["amount"],
                           device_id=t["device_id"], city=t["city"], payee_id=t["payee_id"],
                           score=s["score"], risk=s["risk"], anomaly_pct=s["anomaly_pct"], source="scenario"))
        if s["band"]:
            a = Alert(txn_id=t["txn_id"], band=s["band"])
            a.events.append(AlertEvent(actor_id=user.id, action="created",
                                       detail=f"Scenario transaction scored {s['band']} risk"))
            db.add(a)
            db.flush()
            alert_id = a.id
        db.commit()
    return dict(transaction=t, **s, alert_id=alert_id, explanation=explain(x))


class UrlIn(BaseModel):
    url: str = Field(min_length=3, max_length=2000)


class MessageIn(BaseModel):
    text: str = Field(min_length=3, max_length=5000)


def _log(db, user, kind, text, res):
    # Mask long digit runs (CNIC, card, phone, OTP) before storing what people paste.
    safe = re.sub(r"\d{5,}", lambda m: "#" * len(m.group()), text[:2000])
    db.add(LinkCheck(kind=kind, input=safe, risk=res["risk"], verdict=res["verdict"],
                     user_id=user.id if user else None))
    db.commit()


@router.post("/links/check")
def link_check(body: UrlIn, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    res = check_url(body.url)
    _log(db, user, "url", body.url, res)
    res.pop("features")
    return res


@router.post("/links/message")
def message_check(body: MessageIn, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    res = check_message(body.text)
    for ln in res["links"]:
        ln.pop("features")
    _log(db, user, "message", body.text, res)
    return res


@router.get("/links/history")
def link_history(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.scalars(select(LinkCheck).where(LinkCheck.user_id == user.id)
                      .order_by(LinkCheck.created_at.desc()).limit(25)).all()
    return [dict(kind=r.kind, input=r.input[:160], risk=r.risk, verdict=r.verdict, at=r.created_at) for r in rows]


def _read(name):
    return json.loads((settings.artifacts_dir / "reports" / name).read_text())


@router.get("/model")
def model_card(_: User = Depends(current_user), db: Session = Depends(get_db)):
    meta = json.loads((settings.artifacts_dir / "models" / "meta.json").read_text())
    m = _read("metrics.json")
    decided = db.execute(select(Alert.status, Transaction.label_synthetic).join(Alert.txn)
                         .where(Alert.status.in_(["cleared", "referred"]))).all()
    return dict(metrics=m, links=_read("links_metrics.json"), curves=_read("curves.json"),
                thresholds=meta["thresholds"], features=[dict(name=f, label=meta["labels"][f])
                                                         for f in meta["features"]],
                version=meta["version"], trained_at=meta["trained_at"],
                analyst_decisions=dict(total=len(decided),
                                       agree_with_ground_truth=sum((s == "referred") == bool(y) for s, y in decided)))
