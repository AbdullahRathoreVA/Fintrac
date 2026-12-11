"""Database schema (SQLAlchemy 2.0). Works on SQLite and PostgreSQL."""
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import (Boolean, DateTime, Float, ForeignKey, Integer, String, Text,
                        create_engine)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker

from .config import settings

if settings.database_url.startswith("sqlite:///"):
    Path(settings.database_url.removeprefix("sqlite:///")).parent.mkdir(parents=True, exist_ok=True)
engine = create_engine(settings.database_url, pool_pre_ping=True,
                       connect_args={"check_same_thread": False}
                       if settings.database_url.startswith("sqlite") else {})
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(120), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    role: Mapped[str] = mapped_column(String(20))           # analyst | supervisor
    password_hash: Mapped[str] = mapped_column(String(100))
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Customer(Base):
    __tablename__ = "customers"
    id: Mapped[str] = mapped_column(String(12), primary_key=True)
    home_city: Mapped[str] = mapped_column(String(40))
    account_opened: Mapped[datetime] = mapped_column(DateTime)


class Transaction(Base):
    __tablename__ = "transactions"
    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    customer_id: Mapped[str] = mapped_column(ForeignKey("customers.id"), index=True)
    ts: Mapped[datetime] = mapped_column(DateTime, index=True)
    merchant_id: Mapped[str] = mapped_column(String(12))
    category: Mapped[str] = mapped_column(String(24))
    channel: Mapped[str] = mapped_column(String(20))
    amount: Mapped[float] = mapped_column(Float)
    device_id: Mapped[str] = mapped_column(String(16), index=True)
    city: Mapped[str] = mapped_column(String(40))
    payee_id: Mapped[str] = mapped_column(String(16), default="", index=True)
    score: Mapped[float | None] = mapped_column(Float, nullable=True)       # raw model score
    risk: Mapped[float | None] = mapped_column(Float, nullable=True)        # calibrated probability
    anomaly_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    source: Mapped[str] = mapped_column(String(12), default="dataset")      # dataset | scenario
    label_synthetic: Mapped[int | None] = mapped_column(Integer, nullable=True)  # ground truth, eval only
    customer: Mapped[Customer] = relationship()


class Alert(Base):
    __tablename__ = "alerts"
    id: Mapped[int] = mapped_column(primary_key=True)
    txn_id: Mapped[str] = mapped_column(ForeignKey("transactions.id"), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    band: Mapped[str] = mapped_column(String(10))           # critical | high | medium
    status: Mapped[str] = mapped_column(String(16), default="new", index=True)
    assignee_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    txn: Mapped[Transaction] = relationship()
    assignee: Mapped[User | None] = relationship()
    notes: Mapped[list["CaseNote"]] = relationship(order_by="CaseNote.created_at",
                                                   cascade="all, delete-orphan")
    events: Mapped[list["AlertEvent"]] = relationship(order_by="AlertEvent.at",
                                                      cascade="all, delete-orphan")


class CaseNote(Base):
    __tablename__ = "case_notes"
    id: Mapped[int] = mapped_column(primary_key=True)
    alert_id: Mapped[int] = mapped_column(ForeignKey("alerts.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    author: Mapped[User] = relationship()


class AlertEvent(Base):
    """Audit trail: every status change, assignment and note."""
    __tablename__ = "alert_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    alert_id: Mapped[int] = mapped_column(ForeignKey("alerts.id"), index=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    action: Mapped[str] = mapped_column(String(24))
    detail: Mapped[str] = mapped_column(String(200), default="")
    at: Mapped[datetime] = mapped_column(DateTime, default=now)
    actor: Mapped[User | None] = relationship()


class LinkCheck(Base):
    __tablename__ = "link_checks"
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(8))             # url | message
    input: Mapped[str] = mapped_column(Text)
    risk: Mapped[float] = mapped_column(Float)
    verdict: Mapped[str] = mapped_column(String(16))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
