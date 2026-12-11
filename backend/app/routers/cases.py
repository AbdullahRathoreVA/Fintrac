"""Alerts, case notes, investigation workflow, dashboard and transaction explorer."""
from collections import Counter
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from ..db import Alert, AlertEvent, CaseNote, Transaction, User, get_db, now
from ..security import current_user
from ..services.scoring import explain, features_for, score_vector, txn_dict

router = APIRouter(tags=["cases"])

STATUSES = {"new": "New", "in_review": "In review", "escalated": "Escalated",
            "cleared": "Cleared (no issue found)", "referred": "Referred for action"}
ALLOWED = {"new": {"in_review", "escalated", "cleared", "referred"},
           "in_review": {"escalated", "cleared", "referred", "new"},
           "escalated": {"in_review", "cleared", "referred"},
           "cleared": {"in_review"}, "referred": {"in_review"}}
CLOSED = {"cleared", "referred"}


def txn_out(t: Transaction) -> dict:
    return dict(id=t.id, customer_id=t.customer_id, ts=t.ts, merchant_id=t.merchant_id,
                category=t.category, channel=t.channel, amount=t.amount, device_id=t.device_id,
                city=t.city, payee_id=t.payee_id or None, score=t.score, risk=t.risk,
                anomaly_pct=t.anomaly_pct, source=t.source)


def alert_out(a: Alert) -> dict:
    return dict(id=a.id, band=a.band, status=a.status, status_label=STATUSES[a.status],
                created_at=a.created_at, updated_at=a.updated_at,
                assignee=dict(id=a.assignee.id, name=a.assignee.name) if a.assignee else None,
                notes=len(a.notes), txn=txn_out(a.txn))


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), _: User = Depends(current_user)):
    alerts = db.scalars(select(Alert).options(selectinload(Alert.txn))).all()
    by_day = Counter(a.txn.ts.date().isoformat() for a in alerts)
    open_ = [a for a in alerts if a.status not in CLOSED]
    scored = db.scalar(select(func.count()).where(Transaction.score.is_not(None)))
    total = db.scalar(select(func.count(Transaction.id)))
    span = db.execute(select(func.min(Transaction.ts), func.max(Transaction.ts))).one()
    return dict(
        totals=dict(transactions=total, scored=scored, alerts=len(alerts), open=len(open_),
                    customers=db.scalar(select(func.count(func.distinct(Transaction.customer_id))))),
        by_status={k: sum(a.status == k for a in alerts) for k in STATUSES},
        by_band={b: sum(a.band == b for a in open_) for b in ("critical", "high", "medium")},
        by_category=Counter(a.txn.category for a in open_).most_common(8),
        by_channel=Counter(a.txn.channel for a in open_).most_common(),
        alerts_per_day=sorted(by_day.items()),
        exposure_pkr=round(sum(a.txn.amount for a in open_), 2),
        period=dict(start=span[0], end=span[1]))


@router.get("/alerts")
def list_alerts(status: str | None = None, band: str | None = None, q: str | None = None,
                sort: str = "risk", limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0),
                db: Session = Depends(get_db), _: User = Depends(current_user)):
    stmt = select(Alert).join(Alert.txn).options(selectinload(Alert.txn), selectinload(Alert.assignee),
                                                 selectinload(Alert.notes))
    if status == "open":
        stmt = stmt.where(Alert.status.not_in(CLOSED))
    elif status:
        stmt = stmt.where(Alert.status == status)
    if band:
        stmt = stmt.where(Alert.band == band)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Transaction.id.ilike(like), Transaction.customer_id.ilike(like),
                              Transaction.device_id.ilike(like), Transaction.payee_id.ilike(like),
                              Transaction.merchant_id.ilike(like)))
    order = {"risk": Transaction.score.desc(), "newest": Transaction.ts.desc(),
             "amount": Transaction.amount.desc()}.get(sort, Transaction.score.desc())
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    items = db.scalars(stmt.order_by(order).offset(offset).limit(limit)).all()
    return dict(total=total, items=[alert_out(a) for a in items])


def _get(db, alert_id) -> Alert:
    a = db.get(Alert, alert_id)
    if not a:
        raise HTTPException(404, "Alert not found")
    return a


@router.get("/alerts/{alert_id}")
def alert_detail(alert_id: int, db: Session = Depends(get_db), _: User = Depends(current_user)):
    a = _get(db, alert_id)
    t = a.txn
    x = features_for(db, txn_dict(t))
    hist = db.scalars(select(Transaction).where(Transaction.customer_id == t.customer_id)
                      .order_by(Transaction.ts)).all()
    prior = [h for h in hist if h.ts < t.ts]
    amounts = sorted(h.amount for h in prior) or [0]
    window = (t.ts - timedelta(days=14), t.ts + timedelta(days=14))
    links = [Transaction.device_id == t.device_id]
    if t.payee_id:
        links.append(Transaction.payee_id == t.payee_id)
    related = db.scalars(select(Transaction).where(or_(*links), Transaction.customer_id != t.customer_id,
                                                   Transaction.ts.between(*window))
                         .order_by(Transaction.ts).limit(20)).all()
    rel_alerts = {r.txn_id: r.id for r in db.scalars(select(Alert).where(
        Alert.txn_id.in_([r.id for r in related])))}
    return dict(
        alert=alert_out(a), scores=score_vector(x), explanation=explain(x),
        customer=dict(id=t.customer_id, home_city=t.customer.home_city,
                      account_opened=t.customer.account_opened, prior_transactions=len(prior),
                      median_amount=amounts[len(amounts) // 2],
                      known_devices=sorted({h.device_id for h in prior}),
                      known_cities=sorted({h.city for h in prior})),
        timeline=[txn_out(h) for h in hist if abs((h.ts - t.ts).days) <= 3][-25:],
        related=[dict(**txn_out(r), shared="device" if r.device_id == t.device_id else "payee",
                      alert_id=rel_alerts.get(r.id)) for r in related],
        notes=[dict(id=n.id, body=n.body, author=n.author.name, created_at=n.created_at) for n in a.notes],
        events=[dict(action=e.action, detail=e.detail, at=e.at, actor=e.actor.name if e.actor else "FinTrac")
                for e in a.events],
        allowed_transitions=sorted(ALLOWED[a.status]), statuses=STATUSES)


class AlertUpdate(BaseModel):
    status: str | None = None
    assignee_id: int | None = None
    note: str | None = Field(None, max_length=4000)


@router.patch("/alerts/{alert_id}")
def update_alert(alert_id: int, body: AlertUpdate, db: Session = Depends(get_db),
                 user: User = Depends(current_user)):
    a = _get(db, alert_id)
    if body.status and body.status != a.status:
        if body.status not in ALLOWED[a.status]:
            raise HTTPException(409, f"Cannot move from {STATUSES[a.status]} to {STATUSES.get(body.status, body.status)}")
        if a.status in CLOSED and user.role != "supervisor":
            raise HTTPException(403, "Only a supervisor can reopen a closed case")
        if body.status in CLOSED and not (body.note or "").strip():
            raise HTTPException(422, "Add a note explaining the decision before closing the case")
        a.events.append(AlertEvent(actor_id=user.id, action="status",
                                   detail=f"{STATUSES[a.status]} -> {STATUSES[body.status]}"))
        a.status = body.status
        if a.assignee_id is None:
            a.assignee_id = user.id
    if body.assignee_id is not None and body.assignee_id != a.assignee_id:
        if body.assignee_id != user.id and user.role != "supervisor":
            raise HTTPException(403, "Only a supervisor can assign cases to others")
        target = db.get(User, body.assignee_id)
        if not target:
            raise HTTPException(404, "User not found")
        a.assignee_id = target.id
        a.events.append(AlertEvent(actor_id=user.id, action="assigned", detail=f"Assigned to {target.name}"))
    if body.note and body.note.strip():
        a.notes.append(CaseNote(author_id=user.id, body=body.note.strip()))
        a.events.append(AlertEvent(actor_id=user.id, action="note", detail="Added a case note"))
    a.updated_at = now()
    db.commit()
    return alert_detail(alert_id, db, user)


class NoteIn(BaseModel):
    body: str = Field(min_length=1, max_length=4000)


@router.post("/alerts/{alert_id}/notes", status_code=201)
def add_note(alert_id: int, body: NoteIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    return update_alert(alert_id, AlertUpdate(note=body.body), db, user)


@router.get("/transactions")
def transactions(customer_id: str | None = None, min_risk: float | None = None, q: str | None = None,
                 limit: int = Query(100, ge=1, le=500), db: Session = Depends(get_db),
                 _: User = Depends(current_user)):
    stmt = select(Transaction)
    if customer_id:
        stmt = stmt.where(Transaction.customer_id == customer_id)
    if min_risk is not None:
        stmt = stmt.where(Transaction.risk >= min_risk)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Transaction.id.ilike(like), Transaction.customer_id.ilike(like),
                              Transaction.device_id.ilike(like), Transaction.category.ilike(like)))
    rows = db.scalars(stmt.order_by(Transaction.ts.desc()).limit(limit)).all()
    ids = {r.id for r in rows}
    alert_ids = dict(db.execute(select(Alert.txn_id, Alert.id).where(Alert.txn_id.in_(ids))).all())
    return [dict(**txn_out(r), alert_id=alert_ids.get(r.id)) for r in rows]


@router.get("/users")
def users(db: Session = Depends(get_db), _: User = Depends(current_user)):
    return [dict(id=u.id, name=u.name, role=u.role) for u in db.scalars(select(User))]
