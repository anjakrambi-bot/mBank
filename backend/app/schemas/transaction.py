from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.enums.transaction_status import TransactionStatus
from app.enums.transaction_type import TransactionType


class DepositRequest(BaseModel):
    account_id: UUID
    amount: Decimal = Field(gt=0, description="Positive amount in account currency")
    description: Optional[str] = Field(None, max_length=255)


class WithdrawRequest(BaseModel):
    account_id: UUID
    amount: Decimal = Field(gt=0)
    description: Optional[str] = Field(None, max_length=255)


class TransferRequest(BaseModel):
    from_account_id: UUID
    to_account_number: str = Field(..., min_length=1, max_length=34)
    amount: Decimal = Field(gt=0)
    description: Optional[str] = Field(None, max_length=255)


class TransactionResponse(BaseModel):
    id: UUID
    reference: str
    type: TransactionType
    status: TransactionStatus
    amount: Decimal
    currency: str
    from_account_id: Optional[UUID]
    to_account_id: Optional[UUID]
    description: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


class TransactionListResponse(BaseModel):
    transactions: list[TransactionResponse]
    total: int
    skip: int
    limit: int
