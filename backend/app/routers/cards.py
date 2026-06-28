from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.card import CardListResponse, CardResponse, IssueCardRequest
from app.services import card_service

# /api/cards — card-level operations
router = APIRouter()

# /api/accounts/{account_id}/cards — issue a card on a specific account
account_cards_router = APIRouter()


@router.get("", response_model=CardListResponse)
async def list_my_cards(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """FR-CARD-1: List all cards linked to the authenticated user's accounts."""
    cards = await card_service.list_cards(current_user.id, db)
    return CardListResponse(cards=cards)


@router.get("/{card_id}", response_model=CardResponse)
async def get_card(
    card_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """FR-CARD-1: Get a single card. Returns 403 for another user's card (prevents IDOR)."""
    return await card_service.get_card(card_id, current_user.id, db)


@router.post("/{card_id}/freeze", response_model=CardResponse)
async def freeze_card(
    card_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """FR-CARD-3: Freeze a card."""
    return await card_service.set_freeze_status(card_id, current_user.id, freeze=True, db=db)


@router.post("/{card_id}/unfreeze", response_model=CardResponse)
async def unfreeze_card(
    card_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """FR-CARD-3: Unfreeze a card."""
    return await card_service.set_freeze_status(card_id, current_user.id, freeze=False, db=db)


@router.post("/{card_id}/cancel", response_model=CardResponse)
async def cancel_card(
    card_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Permanently cancel a card."""
    return await card_service.cancel_card(card_id, current_user.id, db)


@account_cards_router.get("/{account_id}/cards", response_model=CardListResponse)
async def list_account_cards(
    account_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List cards for a specific account (ownership enforced)."""
    cards = await card_service.list_account_cards(account_id, current_user.id, db)
    return CardListResponse(cards=cards)


@account_cards_router.post("/{account_id}/cards", response_model=CardResponse, status_code=201)
async def issue_card(
    account_id: UUID,
    data: IssueCardRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """FR-CARD-2: Issue a new simulated card for an account the user owns."""
    return await card_service.issue_card(account_id, current_user.id, data.brand, db)
