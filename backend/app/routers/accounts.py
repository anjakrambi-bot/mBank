from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import get_current_user, get_db, require_admin, require_role
from app.enums.role import UserRole
from app.models.user import User
from app.schemas.account import (
    AccountDetailResponse,
    AccountListResponse,
    AccountResponse,
    OpenAccountRequest,
)
from app.services import account_service

router = APIRouter()
admin_router = APIRouter()


# ── Customer endpoints ────────────────────────────────────────────────────────

@router.get("", response_model=AccountListResponse)
async def list_my_accounts(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """FR-ACC-2.1: List all accounts owned by the authenticated customer."""
    return await account_service.list_accounts(current_user.id, db)


@router.get("/{account_id}", response_model=AccountDetailResponse)
async def get_my_account(
    account_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """FR-ACC-2.2: Full account detail. Returns 403 (not 404) for another user's account."""
    is_admin = current_user.role == UserRole.ADMIN
    return await account_service.get_account(account_id, current_user.id, db, is_admin=is_admin)


@router.post("", response_model=AccountResponse, status_code=201)
async def open_account(
    data: OpenAccountRequest,
    current_user: User = Depends(require_role(UserRole.CUSTOMER)),
    db: AsyncSession = Depends(get_db),
):
    """FR-ACC-1.4: Open an additional account (e.g. savings). Rejects duplicate types."""
    return await account_service.open_account(current_user.id, data.type, db)


# ── Admin endpoints ───────────────────────────────────────────────────────────

@admin_router.post("/{account_id}/freeze", response_model=AccountResponse)
async def freeze_account(
    account_id: UUID,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-ACC-4.2: Admin freezes an account."""
    return await account_service.set_freeze_status(account_id, freeze=True, db=db)


@admin_router.post("/{account_id}/unfreeze", response_model=AccountResponse)
async def unfreeze_account(
    account_id: UUID,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-ACC-4.3: Admin unfreezes an account."""
    return await account_service.set_freeze_status(account_id, freeze=False, db=db)


@admin_router.get("/users/{user_id}/accounts", response_model=AccountListResponse)
async def list_user_accounts_admin(
    user_id: UUID,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-ACC-2.4: Admin retrieves any user's account list."""
    return await account_service.list_user_accounts_admin(user_id, db)
