from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import get_db, require_admin
from app.models.audit_log import AuditAction
from app.models.user import User
from app.schemas.admin import (
    AdminStatsResponse,
    AuditLogListResponse,
    ChangeRoleRequest,
    SetActiveRequest,
    UserDetail,
    UserListItem,
    UserListResponse,
)
from app.enums.role import UserRole
from app.services import admin_service, audit_service

router = APIRouter()


@router.get("/stats", response_model=AdminStatsResponse)
async def get_stats(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-ADMIN-1: Platform-wide stats for the admin dashboard."""
    return await admin_service.get_stats(db)


# ── User management ───────────────────────────────────────────────────────────

@router.get("/users", response_model=UserListResponse)
async def list_users(
    search: Optional[str] = Query(None, description="Search by name or email"),
    role: Optional[UserRole] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-ADMIN-2: List all users with optional search and role filter."""
    return await admin_service.list_users(db, search=search, role=role, skip=skip, limit=limit)


@router.get("/users/{user_id}", response_model=UserDetail)
async def get_user(
    user_id: UUID,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-ADMIN-3: User detail with accounts summary."""
    return await admin_service.get_user(user_id, db)


@router.patch("/users/{user_id}/active", response_model=UserListItem)
async def set_active(
    user_id: UUID,
    data: SetActiveRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-ADMIN-4: Activate or deactivate a user account."""
    result = await admin_service.set_active(user_id, data.is_active, db)
    action = AuditAction.USER_ACTIVATED if data.is_active else AuditAction.USER_DEACTIVATED
    await audit_service.log_event(
        action,
        actor_id=admin.id,
        target_user_id=user_id,
    )
    return result


@router.patch("/users/{user_id}/role", response_model=UserListItem)
async def change_role(
    user_id: UUID,
    data: ChangeRoleRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-ADMIN-5: Change a user's role."""
    result = await admin_service.change_role(user_id, data.role, db)
    await audit_service.log_event(
        AuditAction.ROLE_CHANGE,
        actor_id=admin.id,
        target_user_id=user_id,
        detail=data.role.value,
    )
    return result


# ── Audit log ─────────────────────────────────────────────────────────────────

@router.get("/audit-logs", response_model=AuditLogListResponse)
async def list_audit_logs(
    action: Optional[AuditAction] = Query(None),
    actor_id: Optional[UUID] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-ADMIN-6: Paginated audit log with optional filters."""
    return await admin_service.list_audit_logs(db, action=action, actor_id=actor_id, skip=skip, limit=limit)
