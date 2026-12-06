"""SQLModel database models"""
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Numeric, event
from sqlmodel import Column, DateTime, Field, Integer, SQLModel, String

from app.text import normalize_for_search


class Member(SQLModel, table=True):
    """Member model - stores member information"""

    __tablename__ = "members"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(sa_column=Column(String(255), nullable=False))
    email: str | None = Field(default=None, sa_column=Column(String(255)))
    phone: str | None = Field(default=None, sa_column=Column(String(20)))
    # Lowercased, accent-stripped copy of name used for search; kept in sync by the listener below
    name_search: str = Field(default="", sa_column=Column(String(255), nullable=False, index=True))
    created_at: datetime = Field(
        default_factory=datetime.utcnow,
        sa_column=Column(DateTime, nullable=False, default=datetime.utcnow),
    )


class EntryLog(SQLModel, table=True):
    """Entry log model - tracks when members enter the court"""

    __tablename__ = "entry_logs"

    id: int | None = Field(default=None, primary_key=True)
    member_id: int = Field(sa_column=Column(Integer, nullable=False, index=True))
    timestamp: datetime = Field(
        default_factory=datetime.utcnow,
        sa_column=Column(DateTime, nullable=False, default=datetime.utcnow),
    )
    notes: str | None = Field(default=None, sa_column=Column(String(255)))
    # Set when the record is undone; voided records are kept for audit but excluded everywhere
    voided_at: datetime | None = Field(default=None, sa_column=Column(DateTime, nullable=True))


class PaymentLog(SQLModel, table=True):
    """Payment log model - tracks member payments"""

    __tablename__ = "payment_logs"

    id: int | None = Field(default=None, primary_key=True)
    member_id: int = Field(sa_column=Column(Integer, nullable=False, index=True))
    # Amount in euros, stored as DECIMAL(10,2) for precise monetary values
    # Constraints: > 0 and <= 1000, validated at API level
    amount: Decimal = Field(sa_column=Column(Numeric(10, 2), nullable=False))
    timestamp: datetime = Field(
        default_factory=datetime.utcnow,
        sa_column=Column(DateTime, nullable=False, default=datetime.utcnow),
    )
    notes: str | None = Field(default=None, sa_column=Column(String(255)))
    # Set when the record is undone; voided records are kept for audit but excluded everywhere
    voided_at: datetime | None = Field(default=None, sa_column=Column(DateTime, nullable=True))


@event.listens_for(Member, "before_insert")
@event.listens_for(Member, "before_update")
def _sync_member_name_search(mapper, connection, member: Member) -> None:
    member.name_search = normalize_for_search(member.name)
