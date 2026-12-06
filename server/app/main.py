"""FastAPI application main entry point"""
from datetime import UTC, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.auth import (
    SESSION_COOKIE_NAME,
    auth_disabled,
    check_password,
    create_session_token,
    verify_access,
    verify_session_token,
    web_login_configured,
)
from app.config import settings
from app.database import get_session
from app.models import EntryLog, Member, PaymentLog
from app.schemas import (
    EntryCheckIn,
    EntryResponse,
    LoginRequest,
    MemberCreate,
    MemberResponse,
    PaymentCheckIn,
    PaymentResponse,
    TodayEntry,
    TodayPayment,
    TodayResponse,
    VoidResponse,
)
from app.text import normalize_for_search

# Create FastAPI app
app = FastAPI(
    title="Ace Check-in API",
    description="Tennis club member check-in and payment tracking system for mobile app",
    version="2.1.0",
)

# Add CORS middleware - configured for mobile app access.
# Credentials are not allowed cross-origin: the web client is served from the same origin
# and authenticates with a session cookie, the mobile app uses the X-API-Key header.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure for production
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Health"])
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy", "environment": settings.environment}


# ==================== Web Client Auth ====================


@app.post("/api/auth/login", tags=["Auth"])
async def login(credentials: LoginRequest, response: Response):
    """Log in the web client with the shared front-desk password and set a session cookie"""
    if auth_disabled():
        return {"authenticated": True}
    if not web_login_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Web login is not configured (WEB_PASSWORD and SESSION_SECRET required)",
        )
    if not check_password(credentials.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid password")

    response.set_cookie(
        SESSION_COOKIE_NAME,
        create_session_token(),
        max_age=settings.session_max_age_days * 24 * 3600,
        httponly=True,
        secure=settings.environment == "production",
        samesite="strict",
        path="/api",
    )
    return {"authenticated": True}


@app.post("/api/auth/logout", tags=["Auth"])
async def logout(response: Response):
    """Clear the web client session cookie"""
    response.delete_cookie(SESSION_COOKIE_NAME, path="/api")
    return {"authenticated": False}


@app.get("/api/auth/me", tags=["Auth"])
async def auth_status(request: Request):
    """Tell the web client whether its session is valid, without returning 401"""
    authenticated = auth_disabled() or verify_session_token(
        request.cookies.get(SESSION_COOKIE_NAME)
    )
    return {"authenticated": authenticated}


# ==================== Member Management ====================


@app.post("/api/members", response_model=MemberResponse, tags=["Members"])
async def create_member(
    member: MemberCreate,
    session: Session = Depends(get_session),
    _: str = Depends(verify_access),
):
    """Create a new member"""
    db_member = Member(**member.model_dump())
    session.add(db_member)
    session.commit()
    session.refresh(db_member)
    return db_member


@app.get("/api/members/{member_id}", response_model=MemberResponse, tags=["Members"])
async def get_member(
    member_id: int,
    session: Session = Depends(get_session),
    _: str = Depends(verify_access),
):
    """
    Get member details by ID

    Use this to verify a scanned barcode before logging entry/payment.
    The mobile app should call this first to show member name for confirmation.
    """
    member = session.query(Member).filter(Member.id == member_id).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"Member with ID {member_id} not found"
        )
    return member


@app.get("/api/members", response_model=list[MemberResponse], tags=["Members"])
async def list_members(
    q: str | None = None,
    skip: int = 0,
    limit: int = 100,
    session: Session = Depends(get_session),
    _: str = Depends(verify_access),
):
    """
    List members with pagination, optionally filtered by a search query.

    `q` matches a member ID exactly when it is a number, otherwise every word must appear
    in the name. Matching ignores case and accents ("γιωργος" finds "Γιώργος").
    """
    query = session.query(Member)
    if q and q.strip():
        term = q.strip()
        if term.isdigit():
            query = query.filter(Member.id == int(term))
        else:
            for word in normalize_for_search(term).split():
                query = query.filter(Member.name_search.contains(word, autoescape=True))
        query = query.order_by(Member.name)
    else:
        query = query.order_by(Member.id)
    return query.offset(skip).limit(limit).all()


# ==================== Entry Management ====================


@app.post("/api/entry", response_model=EntryResponse, tags=["Entry"])
async def log_entry(
    entry: EntryCheckIn,
    session: Session = Depends(get_session),
    _: str = Depends(verify_access),
):
    """
    Log a member entry to the court

    Mobile app workflow:
    1. Scan barcode → get member_id
    2. (Optional) Call GET /api/members/{member_id} to show member name
    3. User confirms → POST /api/entry with member_id
    4. Show success with returned member_name and timestamp
    """
    # Verify member exists
    member = session.query(Member).filter(Member.id == entry.member_id).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Member with ID {entry.member_id} not found",
        )

    # Create entry log
    entry_log = EntryLog(member_id=entry.member_id, notes=entry.notes)
    session.add(entry_log)
    session.commit()
    session.refresh(entry_log)

    # Return response with member details for confirmation screen
    return EntryResponse(
        id=entry_log.id,
        member_id=entry_log.member_id,
        member_name=member.name,
        timestamp=entry_log.timestamp,
        notes=entry_log.notes,
        message=f"Entry logged for {member.name}",
    )


@app.post("/api/entry/{entry_id}/void", response_model=VoidResponse, tags=["Entry"])
async def void_entry(
    entry_id: int,
    session: Session = Depends(get_session),
    _: str = Depends(verify_access),
):
    """Undo an entry logged by mistake. The record is kept but excluded from all results."""
    entry = session.query(EntryLog).filter(EntryLog.id == entry_id).first()
    if not entry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"Entry with ID {entry_id} not found"
        )
    if entry.voided_at is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=f"Entry {entry_id} is already voided"
        )
    entry.voided_at = datetime.utcnow()
    session.commit()
    session.refresh(entry)
    return VoidResponse(id=entry.id, voided_at=entry.voided_at, message=f"Entry {entry_id} voided")


@app.get("/api/entries/{member_id}", tags=["Entry"])
async def get_member_entries(
    member_id: int,
    skip: int = 0,
    limit: int = 100,
    session: Session = Depends(get_session),
    _: str = Depends(verify_access),
):
    """Get entry history for a member"""
    member = session.query(Member).filter(Member.id == member_id).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"Member with ID {member_id} not found"
        )

    entries = (
        session.query(EntryLog)
        .filter(EntryLog.member_id == member_id, EntryLog.voided_at.is_(None))
        .order_by(EntryLog.timestamp.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return {
        "member_id": member_id,
        "member_name": member.name,
        "total_entries": len(entries),
        "entries": entries,
    }


# ==================== Payment Management ====================


@app.post("/api/payment", response_model=PaymentResponse, tags=["Payment"])
async def log_payment(
    payment: PaymentCheckIn,
    session: Session = Depends(get_session),
    _: str = Depends(verify_access),
):
    """
    Log a member payment

    Mobile app workflow:
    1. Scan barcode → get member_id
    2. (Optional) Call GET /api/members/{member_id} to show member name
    3. User enters amount (0.01 to 1000.00, max 2 decimal places)
    4. User confirms → POST /api/payment with member_id and amount
    5. Show success with returned details

    Validation:
    - amount must be > 0 and <= 1000
    - amount must have at most 2 decimal places
    """
    # Verify member exists
    member = session.query(Member).filter(Member.id == payment.member_id).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Member with ID {payment.member_id} not found",
        )

    # Create payment log (amount is already validated by schema)
    payment_log = PaymentLog(
        member_id=payment.member_id,
        amount=payment.amount,  # Stored as DECIMAL(10,2)
        notes=payment.notes,
    )
    session.add(payment_log)
    session.commit()
    session.refresh(payment_log)

    # Return response with member details for confirmation screen
    return PaymentResponse(
        id=payment_log.id,
        member_id=payment_log.member_id,
        member_name=member.name,
        amount=payment_log.amount,
        timestamp=payment_log.timestamp,
        notes=payment_log.notes,
        message=f"Payment of €{payment_log.amount:.2f} logged for {member.name}",
    )


@app.post("/api/payment/{payment_id}/void", response_model=VoidResponse, tags=["Payment"])
async def void_payment(
    payment_id: int,
    session: Session = Depends(get_session),
    _: str = Depends(verify_access),
):
    """Undo a payment logged by mistake. The record is kept but excluded from all results."""
    payment = session.query(PaymentLog).filter(PaymentLog.id == payment_id).first()
    if not payment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Payment with ID {payment_id} not found",
        )
    if payment.voided_at is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Payment {payment_id} is already voided",
        )
    payment.voided_at = datetime.utcnow()
    session.commit()
    session.refresh(payment)
    return VoidResponse(
        id=payment.id, voided_at=payment.voided_at, message=f"Payment {payment_id} voided"
    )


@app.get("/api/payments/{member_id}", tags=["Payment"])
async def get_member_payments(
    member_id: int,
    skip: int = 0,
    limit: int = 100,
    session: Session = Depends(get_session),
    _: str = Depends(verify_access),
):
    """Get payment history for a member"""
    member = session.query(Member).filter(Member.id == member_id).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"Member with ID {member_id} not found"
        )

    payments = (
        session.query(PaymentLog)
        .filter(PaymentLog.member_id == member_id, PaymentLog.voided_at.is_(None))
        .order_by(PaymentLog.timestamp.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    # Build response with amounts as-is (already stored as decimal)
    payments_response = [
        {
            "id": p.id,
            "member_id": p.member_id,
            "amount": float(p.amount),
            "timestamp": p.timestamp,
            "notes": p.notes,
        }
        for p in payments
    ]

    total_amount = sum(p.amount for p in payments)

    return {
        "member_id": member_id,
        "member_name": member.name,
        "total_payments": len(payments),
        "total_amount": float(total_amount),
        "payments": payments_response,
    }


@app.get("/api/member/{member_id}/summary", tags=["Summary"])
async def get_member_summary(
    member_id: int,
    session: Session = Depends(get_session),
    _: str = Depends(verify_access),
):
    """
    Get complete summary for a member - entries and payments

    Useful for mobile app member detail screen.
    """
    member = session.query(Member).filter(Member.id == member_id).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"Member with ID {member_id} not found"
        )

    entries = (
        session.query(EntryLog)
        .filter(EntryLog.member_id == member_id, EntryLog.voided_at.is_(None))
        .all()
    )
    payments = (
        session.query(PaymentLog)
        .filter(PaymentLog.member_id == member_id, PaymentLog.voided_at.is_(None))
        .all()
    )

    total_amount = sum(p.amount for p in payments)
    last_entry = max((e.timestamp for e in entries), default=None)
    last_payment = max((p.timestamp for p in payments), default=None)

    return {
        "member": {
            "id": member.id,
            "name": member.name,
            "email": member.email,
            "phone": member.phone,
            "created_at": member.created_at,
        },
        "stats": {
            "total_entries": len(entries),
            "total_payments": len(payments),
            "total_amount_paid": float(total_amount),
            "last_entry": last_entry,
            "last_payment": last_payment,
        },
    }


# ==================== Today ====================


def club_day_bounds_utc(now_utc: datetime | None = None) -> tuple[datetime, datetime, str]:
    """
    Return the start and end of the current club-local day as naive UTC datetimes
    (matching how timestamps are stored), plus the local date in ISO format.
    """
    tz = ZoneInfo(settings.club_timezone)
    now_utc = now_utc or datetime.now(UTC)
    local_date = now_utc.astimezone(tz).date()
    start_local = datetime.combine(local_date, time.min, tzinfo=tz)
    end_local = datetime.combine(local_date + timedelta(days=1), time.min, tzinfo=tz)

    def to_naive_utc(dt: datetime) -> datetime:
        return dt.astimezone(UTC).replace(tzinfo=None)

    return to_naive_utc(start_local), to_naive_utc(end_local), local_date.isoformat()


@app.get("/api/today", response_model=TodayResponse, tags=["Summary"])
async def get_today(
    session: Session = Depends(get_session),
    _: str = Depends(verify_access),
):
    """
    Entries and payments logged today in the club's timezone, newest first.

    Voided records are excluded. Used by the web client's front-desk panel.
    """
    start, end, local_date = club_day_bounds_utc()

    entry_rows = (
        session.query(EntryLog, Member.name)
        .join(Member, Member.id == EntryLog.member_id)
        .filter(
            EntryLog.timestamp >= start,
            EntryLog.timestamp < end,
            EntryLog.voided_at.is_(None),
        )
        .order_by(EntryLog.timestamp.desc())
        .all()
    )
    payment_rows = (
        session.query(PaymentLog, Member.name)
        .join(Member, Member.id == PaymentLog.member_id)
        .filter(
            PaymentLog.timestamp >= start,
            PaymentLog.timestamp < end,
            PaymentLog.voided_at.is_(None),
        )
        .order_by(PaymentLog.timestamp.desc())
        .all()
    )

    entries = [
        TodayEntry(
            id=e.id, member_id=e.member_id, member_name=name, timestamp=e.timestamp, notes=e.notes
        )
        for e, name in entry_rows
    ]
    payments = [
        TodayPayment(
            id=p.id,
            member_id=p.member_id,
            member_name=name,
            amount=p.amount,
            timestamp=p.timestamp,
            notes=p.notes,
        )
        for p, name in payment_rows
    ]
    return TodayResponse(
        date=local_date,
        entries=entries,
        payments=payments,
        total_amount=sum((p.amount for p in payments), Decimal("0.00")),
    )
