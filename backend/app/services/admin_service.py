from typing import Optional
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.enums.role import UserRole
from app.models.account import Account
from app.models.audit_log import AuditAction, AuditLog
from app.models.user import User
from app.schemas.admin import (
    AdminStatsResponse,
    AuditLogListResponse,
    AuditLogResponse,
    UserDetail,
    UserListItem,
    UserListResponse,
)


async def list_users(
    db: AsyncSession,
    search: Optional[str] = None,
    role: Optional[UserRole] = None,
    skip: int = 0,
    limit: int = 20,
) -> UserListResponse:
    q = select(User)
    if search:
        term = f"%{search}%"
        q = q.where(User.full_name.ilike(term) | User.email.ilike(term))
    if role is not None:
        q = q.where(User.role == role)

    total_result = await db.execute(select(func.count()).select_from(q.subquery()))
    total = total_result.scalar_one()

    q = q.order_by(User.created_at.desc()).offset(skip).limit(limit)
    result = await db.execute(q)
    users = result.scalars().all()

    return UserListResponse(
        users=[UserListItem.model_validate(u) for u in users],
        total=total,
        skip=skip,
        limit=limit,
    )


async def get_user(user_id: UUID, db: AsyncSession) -> UserDetail:
    result = await db.execute(
        select(User).options(selectinload(User.accounts)).where(User.id == user_id)
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return UserDetail.model_validate(user)


async def set_active(user_id: UUID, is_active: bool, db: AsyncSession) -> UserListItem:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if user.is_active == is_active:
        label = "active" if is_active else "inactive"
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"User is already {label}",
        )

    user.is_active = is_active
    await db.commit()
    await db.refresh(user)
    return UserListItem.model_validate(user)


async def change_role(
    user_id: UUID,
    role: UserRole,
    db: AsyncSession,
) -> UserListItem:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if user.role == role:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"User already has role {role.value}",
        )

    user.role = role
    await db.commit()
    await db.refresh(user)
    return UserListItem.model_validate(user)


async def get_stats(db: AsyncSession) -> AdminStatsResponse:
    total_users = (await db.execute(select(func.count(User.id)))).scalar_one()
    active_users = (
        await db.execute(select(func.count(User.id)).where(User.is_active == True))  # noqa: E712
    ).scalar_one()
    total_accounts = (await db.execute(select(func.count(Account.id)))).scalar_one()
    recent_audit_events = (
        await db.execute(select(func.count(AuditLog.id)))
    ).scalar_one()

    return AdminStatsResponse(
        total_users=total_users,
        active_users=active_users,
        total_accounts=total_accounts,
        recent_audit_events=recent_audit_events,
    )


async def list_audit_logs(
    db: AsyncSession,
    action: Optional[AuditAction] = None,
    actor_id: Optional[UUID] = None,
    skip: int = 0,
    limit: int = 50,
) -> AuditLogListResponse:
    q = select(AuditLog)
    if action is not None:
        q = q.where(AuditLog.action == action)
    if actor_id is not None:
        q = q.where(AuditLog.actor_id == actor_id)

    total_result = await db.execute(select(func.count()).select_from(q.subquery()))
    total = total_result.scalar_one()

    q = q.order_by(AuditLog.created_at.desc()).offset(skip).limit(limit)
    rows = (await db.execute(q)).scalars().all()

    # Collect unique user IDs to batch-fetch emails
    user_ids = set()
    for row in rows:
        if row.actor_id:
            user_ids.add(row.actor_id)
        if row.target_user_id:
            user_ids.add(row.target_user_id)

    email_map: dict[UUID, str] = {}
    if user_ids:
        users = (
            await db.execute(select(User).where(User.id.in_(user_ids)))
        ).scalars().all()
        email_map = {u.id: u.email for u in users}

    logs = [
        AuditLogResponse(
            id=row.id,
            action=row.action,
            actor_id=row.actor_id,
            actor_email=email_map.get(row.actor_id) if row.actor_id else None,
            target_user_id=row.target_user_id,
            target_user_email=email_map.get(row.target_user_id) if row.target_user_id else None,
            ip_address=row.ip_address,
            detail=row.detail,
            created_at=row.created_at,
        )
        for row in rows
    ]

    return AuditLogListResponse(logs=logs, total=total, skip=skip, limit=limit)
