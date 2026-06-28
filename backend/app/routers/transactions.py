from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import get_current_user, get_db, require_admin
from app.enums.role import UserRole
from app.enums.transaction_type import TransactionType
from app.models.user import User
from app.schemas.transaction import (
    DepositRequest,
    TransactionListResponse,
    TransactionResponse,
    TransferRequest,
    WithdrawRequest,
)
from app.services import transaction_service

router = APIRouter()
admin_router = APIRouter()


# ── Customer endpoints ────────────────────────────────────────────────────────

@router.get("", response_model=TransactionListResponse)
async def list_transactions(
    account_id: Optional[UUID] = Query(None),
    type: Optional[TransactionType] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List transactions for the authenticated user, optionally filtered by account or type."""
    is_admin = current_user.role == UserRole.ADMIN
    txns, total = await transaction_service.list_transactions(
        current_user_id=current_user.id,
        db=db,
        account_id=account_id,
        txn_type=type,
        skip=skip,
        limit=limit,
        is_admin=is_admin,
    )
    return TransactionListResponse(transactions=txns, total=total, skip=skip, limit=limit)


@router.get("/{txn_id}", response_model=TransactionResponse)
async def get_transaction(
    txn_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get a single transaction. Returns 403 if the user owns neither account."""
    is_admin = current_user.role == UserRole.ADMIN
    return await transaction_service.get_transaction(txn_id, current_user.id, db, is_admin=is_admin)


@router.post("/deposit", response_model=TransactionResponse, status_code=201)
async def deposit(
    data: DepositRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Credit an account. The account must belong to the authenticated user."""
    from app.services import account_service
    # IDOR guard: verify account ownership before depositing
    await account_service.get_account(data.account_id, current_user.id, db, is_admin=False)
    return await transaction_service.deposit(data.account_id, data.amount, data.description, db)


@router.post("/withdraw", response_model=TransactionResponse, status_code=201)
async def withdraw(
    data: WithdrawRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Debit an account. The account must belong to the authenticated user."""
    from app.services import account_service
    await account_service.get_account(data.account_id, current_user.id, db, is_admin=False)
    return await transaction_service.withdraw(data.account_id, data.amount, data.description, db)


@router.post("/transfer", response_model=TransactionResponse, status_code=201)
async def transfer(
    data: TransferRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Atomically move funds between accounts. Source must belong to the authenticated user."""
    from app.services import account_service
    await account_service.get_account(data.from_account_id, current_user.id, db, is_admin=False)
    return await transaction_service.transfer(
        data.from_account_id, data.to_account_number, data.amount, data.description, db
    )


# ── Admin endpoints ───────────────────────────────────────────────────────────

@admin_router.get("/transactions", response_model=TransactionListResponse)
async def admin_list_transactions(
    account_id: Optional[UUID] = Query(None),
    type: Optional[TransactionType] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Admin: list all transactions across the platform."""
    txns, total = await transaction_service.list_transactions(
        current_user_id=None,
        db=db,
        account_id=account_id,
        txn_type=type,
        skip=skip,
        limit=limit,
        is_admin=True,
    )
    return TransactionListResponse(transactions=txns, total=total, skip=skip, limit=limit)
