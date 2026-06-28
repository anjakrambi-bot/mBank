import uuid
from decimal import Decimal
from typing import Optional
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.enums.account_type import AccountStatus
from app.enums.transaction_status import TransactionStatus
from app.enums.transaction_type import TransactionType
from app.models.account import Account
from app.models.transaction import Transaction


def _ref() -> str:
    return uuid.uuid4().hex.upper()


async def deposit(
    account_id: UUID,
    amount: Decimal,
    description: Optional[str],
    db: AsyncSession,
) -> Transaction:
    result = await db.execute(
        select(Account).where(Account.id == account_id).with_for_update()
    )
    account = result.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    if account.status != AccountStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Account is not active")

    account.balance += amount
    txn = Transaction(
        reference=_ref(),
        type=TransactionType.DEPOSIT,
        status=TransactionStatus.COMPLETED,
        amount=amount,
        currency=account.currency,
        from_account_id=None,
        to_account_id=account_id,
        description=description,
    )
    db.add(txn)
    await db.commit()
    await db.refresh(txn)
    return txn


async def withdraw(
    account_id: UUID,
    amount: Decimal,
    description: Optional[str],
    db: AsyncSession,
) -> Transaction:
    result = await db.execute(
        select(Account).where(Account.id == account_id).with_for_update()
    )
    account = result.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    if account.status != AccountStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Account is not active")
    if account.balance < amount:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Insufficient funds")

    account.balance -= amount
    txn = Transaction(
        reference=_ref(),
        type=TransactionType.WITHDRAWAL,
        status=TransactionStatus.COMPLETED,
        amount=amount,
        currency=account.currency,
        from_account_id=account_id,
        to_account_id=None,
        description=description,
    )
    db.add(txn)
    await db.commit()
    await db.refresh(txn)
    return txn


async def transfer(
    from_account_id: UUID,
    to_account_number: str,
    amount: Decimal,
    description: Optional[str],
    db: AsyncSession,
) -> Transaction:
    # Resolve destination by account number
    dest_result = await db.execute(
        select(Account).where(Account.account_number == to_account_number)
    )
    to_account = dest_result.scalar_one_or_none()
    if not to_account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination account not found")

    if from_account_id == to_account.id:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Cannot transfer to the same account")

    # Lock both rows in a consistent order (by UUID string) to prevent deadlocks
    ids_ordered = sorted([from_account_id, to_account.id], key=str)
    lock_result = await db.execute(
        select(Account)
        .where(Account.id.in_(ids_ordered))
        .order_by(Account.id)
        .with_for_update()
    )
    accounts = {a.id: a for a in lock_result.scalars().all()}

    from_account = accounts.get(from_account_id)
    to_account_locked = accounts.get(to_account.id)

    if not from_account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source account not found")

    if from_account.status != AccountStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Source account is not active")
    if to_account_locked.status == AccountStatus.CLOSED:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Destination account is closed")
    if from_account.balance < amount:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Insufficient funds")

    from_account.balance -= amount
    to_account_locked.balance += amount

    txn = Transaction(
        reference=_ref(),
        type=TransactionType.TRANSFER,
        status=TransactionStatus.COMPLETED,
        amount=amount,
        currency=from_account.currency,
        from_account_id=from_account_id,
        to_account_id=to_account_locked.id,
        description=description,
    )
    db.add(txn)
    await db.commit()
    await db.refresh(txn)
    return txn


async def get_transaction(
    txn_id: UUID,
    current_user_id: UUID,
    db: AsyncSession,
    is_admin: bool = False,
) -> Transaction:
    result = await db.execute(select(Transaction).where(Transaction.id == txn_id))
    txn = result.scalar_one_or_none()
    if not txn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found")

    if not is_admin:
        # Ownership: user must own at least one of the accounts involved
        owned = await db.execute(
            select(Account.id).where(Account.user_id == current_user_id)
        )
        owned_ids = set(owned.scalars().all())
        if txn.from_account_id not in owned_ids and txn.to_account_id not in owned_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    return txn


async def list_transactions(
    current_user_id: UUID,
    db: AsyncSession,
    account_id: Optional[UUID] = None,
    txn_type: Optional[TransactionType] = None,
    skip: int = 0,
    limit: int = 20,
    is_admin: bool = False,
) -> tuple[list[Transaction], int]:
    if not is_admin:
        owned = await db.execute(
            select(Account.id).where(Account.user_id == current_user_id)
        )
        user_account_ids = list(owned.scalars().all())

        if account_id is not None:
            if account_id not in user_account_ids:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
            filter_ids = [account_id]
        else:
            filter_ids = user_account_ids

        scope = or_(
            Transaction.from_account_id.in_(filter_ids),
            Transaction.to_account_id.in_(filter_ids),
        )
    else:
        if account_id is not None:
            scope = or_(
                Transaction.from_account_id == account_id,
                Transaction.to_account_id == account_id,
            )
        else:
            scope = True  # no filter

    conditions = [scope]
    if txn_type is not None:
        conditions.append(Transaction.type == txn_type)

    base = select(Transaction).where(*conditions)

    count_result = await db.execute(select(func.count()).select_from(base.subquery()))
    total = count_result.scalar()

    rows = await db.execute(
        base.order_by(Transaction.created_at.desc()).offset(skip).limit(limit)
    )
    return list(rows.scalars().all()), total
