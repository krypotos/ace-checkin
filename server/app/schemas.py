"""Pydantic schemas for API requests and responses"""
from datetime import datetime
from decimal import Decimal, InvalidOperation

from pydantic import BaseModel, Field, field_validator

# ==================== Member Schemas ====================


class MemberBase(BaseModel):
    """Base member schema"""

    name: str = Field(..., min_length=1, max_length=255)
    email: str | None = Field(None, max_length=255)
    phone: str | None = Field(None, max_length=20)  # matches the members.phone column


class MemberCreate(MemberBase):
    """Schema for creating a member"""

    pass


class MemberResponse(MemberBase):
    """Schema for member response"""

    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# ==================== Entry Schemas ====================


class EntryCheckIn(BaseModel):
    """Schema for entry check-in request from mobile app"""

    member_id: int = Field(..., gt=0, description="Member ID from scanned barcode")
    notes: str | None = Field(
        None, max_length=255, description="Optional notes (e.g., court number)"
    )


class EntryResponse(BaseModel):
    """
    Schema for entry response - includes member details for mobile app confirmation
    """

    id: int
    member_id: int
    member_name: str
    timestamp: datetime
    notes: str | None = None
    message: str  # Human-readable confirmation message

    class Config:
        from_attributes = True


# ==================== Payment Schemas ====================


class PaymentCheckIn(BaseModel):
    """Schema for payment request from mobile app"""

    member_id: int = Field(..., gt=0, description="Member ID from scanned barcode")
    amount: Decimal = Field(
        ...,
        gt=0,
        le=1000,
        description="Payment amount in euros (0.01 to 1000.00, max 2 decimal places)",
    )
    notes: str | None = Field(None, max_length=255, description="Optional payment notes")

    @field_validator("amount")
    @classmethod
    def validate_decimal_places(cls, v: Decimal) -> Decimal:
        """Ensure amount has at most 2 decimal places"""
        try:
            # Convert to Decimal if not already
            decimal_value = Decimal(str(v))
            # Check decimal places by quantizing
            quantized = decimal_value.quantize(Decimal("0.01"))
            if decimal_value != quantized:
                raise ValueError("Amount must have at most 2 decimal places")
            return quantized
        except InvalidOperation as e:
            raise ValueError(f"Invalid decimal value: {e}") from e


class PaymentResponse(BaseModel):
    """
    Schema for payment response - includes member details for mobile app confirmation
    """

    id: int
    member_id: int
    member_name: str
    amount: Decimal  # Amount in euros
    timestamp: datetime
    notes: str | None = None
    message: str  # Human-readable confirmation message

    class Config:
        from_attributes = True


class VoidResponse(BaseModel):
    """Schema for the response after voiding an entry or payment"""

    id: int
    voided_at: datetime
    message: str


# ==================== Today Schemas ====================


class TodayEntry(BaseModel):
    id: int
    member_id: int
    member_name: str
    timestamp: datetime
    notes: str | None = None


class TodayPayment(BaseModel):
    id: int
    member_id: int
    member_name: str
    amount: Decimal
    timestamp: datetime
    notes: str | None = None


class TodayResponse(BaseModel):
    """Non-voided entries and payments logged today (club local time), newest first"""

    date: str  # ISO date in club timezone
    entries: list[TodayEntry]
    payments: list[TodayPayment]
    total_amount: Decimal


# ==================== Auth Schemas ====================


class LoginRequest(BaseModel):
    password: str = Field(..., min_length=1, max_length=255)


# ==================== Error Schemas ====================


class ErrorResponse(BaseModel):
    """Schema for error responses"""

    detail: str
    error_code: str | None = None
