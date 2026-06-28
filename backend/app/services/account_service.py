import uuid
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.enums.account_type import AccountStatus, AccountType
from app.models.account import Account
from app.schemas.account import AccountListResponse


def generate_account_number() -> str:
    """18-character unique account identifier: MB prefix + 16 hex digits."""
    return "MB" + uuid.uuid4().hex[:16].upper()


async def create_default_account(user_id: UUID, db: AsyncSession) -> Account:
    """Create the default CHECKING account for a newly registered user.
    The caller is responsible for flushing/committing the session."""
    account = Account(
        user_id=user_id,
        account_number=generate_account_number(),
        type=AccountType.CHECKING,
        status=AccountStatus.ACTIVE,
    )
    db.add(account)
    return account


async def list_accounts(user_id: UUID, db: AsyncSession) -> AccountListResponse:
    result = await db.execute(
        select(Account)
        .where(Account.user_id == user_id)
        .order_by(Account.created_at.desc())
    )
    accounts = result.scalars().all()
    total = sum((a.balance for a in accounts), Decimal("0"))
    return AccountListResponse(accounts=list(accounts), total_balance=total)


async def get_account(
    account_id: UUID,
    current_user_id: UUID,
    db: AsyncSession,
    is_admin: bool = False,
) -> Account:
    result = await db.execute(select(Account).where(Account.id == account_id))
    account = result.scalar_one_or_none()

    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    # FR-ACC-2.3 / FR-RBAC-3: scope to owner; return 403 (not 404) to prevent enumeration
    if not is_admin and account.user_id != current_user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    return account


async def open_account(
    user_id: UUID,
    account_type: AccountType,
    db: AsyncSession,
) -> Account:
    """Open an additional account for a customer (FR-ACC-1.4). Rejects duplicate types."""
    existing = await db.execute(
        select(Account).where(
            Account.user_id == user_id,
            Account.type == account_type,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"You already have a {account_type.value} account",
        )

    account = Account(
        user_id=user_id,
        account_number=generate_account_number(),
        type=account_type,
        status=AccountStatus.ACTIVE,
    )
    db.add(account)
    await db.commit()
    await db.refresh(account)
    return account


async def set_freeze_status(
    account_id: UUID,
    freeze: bool,
    db: AsyncSession,
) -> Account:
    """Admin freeze / unfreeze. (FR-ACC-4.2 / FR-ACC-4.3)"""
    result = await db.execute(select(Account).where(Account.id == account_id))
    account = result.scalar_one_or_none()

    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    target_status = AccountStatus.FROZEN if freeze else AccountStatus.ACTIVE

    if account.status == target_status:
        label = "frozen" if freeze else "not frozen"
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Account is already {label}",
        )

    account.status = target_status
    await db.commit()
    await db.refresh(account)
    return account


async def list_user_accounts_admin(user_id: UUID, db: AsyncSession) -> AccountListResponse:
    """Admin view of any user's accounts (FR-ACC-2.4)."""
    result = await db.execute(
        select(Account)
        .where(Account.user_id == user_id)
        .order_by(Account.created_at.desc())
    )
    accounts = result.scalars().all()
    total = sum((a.balance for a in accounts), Decimal("0"))
    return AccountListResponse(accounts=list(accounts), total_balance=total)
