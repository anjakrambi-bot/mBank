from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel

from app.enums.account_type import AccountStatus, AccountType


class AccountResponse(BaseModel):
    id: UUID
    account_number: str
    type: AccountType
    currency: str
    balance: Decimal
    status: AccountStatus
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AccountDetailResponse(AccountResponse):
    user_id: UUID


class AccountListResponse(BaseModel):
    accounts: list[AccountResponse]
    total_balance: Decimal


class OpenAccountRequest(BaseModel):
    type: AccountType
