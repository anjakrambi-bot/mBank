import random
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.enums.account_type import AccountStatus
from app.enums.card import CardBrand, CardStatus
from app.models.account import Account
from app.models.card import Card

_MAX_CARDS_PER_ACCOUNT = 3


def _generate_last4() -> str:
    return str(random.randint(1000, 9999))


def _expiry(months_ahead: int = 36) -> tuple[int, int]:
    now = datetime.now(tz=timezone.utc)
    total = now.month - 1 + months_ahead
    return (total % 12) + 1, now.year + total // 12


async def _owned_card(card_id: UUID, user_id: UUID, db: AsyncSession) -> Card:
    """Fetch card and verify ownership via its linked account. Returns 403 (not 404) on mismatch."""
    result = await db.execute(select(Card).where(Card.id == card_id))
    card = result.scalar_one_or_none()
    if not card:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Card not found")

    acc_result = await db.execute(select(Account).where(Account.id == card.account_id))
    account = acc_result.scalar_one_or_none()
    if not account or account.user_id != user_id:
        # 403 prevents IDOR enumeration
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    return card


async def list_cards(user_id: UUID, db: AsyncSession) -> list[Card]:
    """FR-CARD-1: All cards across all accounts owned by the user."""
    result = await db.execute(
        select(Card)
        .join(Account, Card.account_id == Account.id)
        .where(Account.user_id == user_id)
        .order_by(Card.created_at.desc())
    )
    return list(result.scalars().all())


async def list_account_cards(
    account_id: UUID,
    user_id: UUID,
    db: AsyncSession,
) -> list[Card]:
    """Cards for a specific account, with ownership check."""
    acc_result = await db.execute(select(Account).where(Account.id == account_id))
    account = acc_result.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    if account.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    result = await db.execute(
        select(Card)
        .where(Card.account_id == account_id)
        .order_by(Card.created_at.desc())
    )
    return list(result.scalars().all())


async def get_card(card_id: UUID, user_id: UUID, db: AsyncSession) -> Card:
    """FR-CARD-1: Single card detail with ownership check."""
    return await _owned_card(card_id, user_id, db)


async def issue_card(
    account_id: UUID,
    user_id: UUID,
    brand: CardBrand,
    db: AsyncSession,
) -> Card:
    """FR-CARD-2: Issue a simulated card on an active account the user owns."""
    acc_result = await db.execute(select(Account).where(Account.id == account_id))
    account = acc_result.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    if account.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    if account.status != AccountStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot issue a card on a frozen or closed account",
        )

    non_cancelled = await db.execute(
        select(Card).where(
            Card.account_id == account_id,
            Card.status != CardStatus.CANCELLED,
        )
    )
    if len(list(non_cancelled.scalars().all())) >= _MAX_CARDS_PER_ACCOUNT:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Maximum of {_MAX_CARDS_PER_ACCOUNT} active cards per account",
        )

    month, year = _expiry(months_ahead=36)
    card = Card(
        account_id=account_id,
        brand=brand,
        last4=_generate_last4(),
        expiry_month=month,
        expiry_year=year,
        status=CardStatus.ACTIVE,
    )
    db.add(card)
    await db.commit()
    await db.refresh(card)
    return card


async def set_freeze_status(
    card_id: UUID,
    user_id: UUID,
    freeze: bool,
    db: AsyncSession,
) -> Card:
    """FR-CARD-3: Freeze or unfreeze a card."""
    card = await _owned_card(card_id, user_id, db)

    if card.status == CardStatus.CANCELLED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot change status of a cancelled card",
        )

    target = CardStatus.FROZEN if freeze else CardStatus.ACTIVE
    if card.status == target:
        label = "already frozen" if freeze else "not frozen"
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Card is {label}")

    card.status = target
    await db.commit()
    await db.refresh(card)
    return card


async def cancel_card(card_id: UUID, user_id: UUID, db: AsyncSession) -> Card:
    """Permanently cancel a card."""
    card = await _owned_card(card_id, user_id, db)

    if card.status == CardStatus.CANCELLED:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Card is already cancelled")

    card.status = CardStatus.CANCELLED
    await db.commit()
    await db.refresh(card)
    return card
