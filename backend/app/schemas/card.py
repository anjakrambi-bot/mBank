from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.enums.card import CardBrand, CardStatus


class CardResponse(BaseModel):
    id: UUID
    account_id: UUID
    brand: CardBrand
    last4: str
    expiry_month: int
    expiry_year: int
    status: CardStatus
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class CardListResponse(BaseModel):
    cards: list[CardResponse]


class IssueCardRequest(BaseModel):
    brand: CardBrand = CardBrand.VISA
