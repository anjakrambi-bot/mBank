import redis.asyncio as aioredis
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.rate_limit import enforce_rate_limit
from app.dependencies import get_current_user, get_db, get_redis
from app.models.audit_log import AuditAction
from app.models.user import User
from app.schemas.auth import (
    LoginRequest,
    ProfileUpdateRequest,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
    UserProfile,
)
from app.services import auth_service, audit_service

router = APIRouter()


def _ip(request: Request) -> str | None:
    return request.client.host if request.client else None


@router.post("/register", response_model=TokenResponse, status_code=201)
async def register(
    data: RegisterRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    redis: aioredis.Redis = Depends(get_redis),
):
    result = await auth_service.register(data, db, redis)
    await audit_service.log_event(
        AuditAction.LOGIN_SUCCESS,
        ip_address=_ip(request),
        detail=f"register:{data.email}",
    )
    return result


@router.post("/login", response_model=TokenResponse)
async def login(
    data: LoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    redis: aioredis.Redis = Depends(get_redis),
):
    ip = _ip(request)
    # FR-SEC-4: rate-limit login by IP to block brute-force
    if ip:
        await enforce_rate_limit(
            redis,
            f"rl:login:{ip}",
            settings.LOGIN_RATE_LIMIT,
            settings.LOGIN_RATE_WINDOW_SECONDS,
        )
    try:
        result = await auth_service.login(data, db, redis)
    except HTTPException:
        await audit_service.log_event(
            AuditAction.LOGIN_FAILED,
            ip_address=ip,
            detail=data.email,
        )
        raise
    await audit_service.log_event(
        AuditAction.LOGIN_SUCCESS,
        ip_address=ip,
        detail=data.email,
    )
    return result


@router.post("/refresh", response_model=TokenResponse)
async def refresh(
    data: RefreshRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    redis: aioredis.Redis = Depends(get_redis),
):
    return await auth_service.refresh_tokens(
        data.refresh_token, db, redis, ip_address=_ip(request)
    )


@router.post("/logout", status_code=204)
async def logout(
    data: RefreshRequest,
    request: Request,
    redis: aioredis.Redis = Depends(get_redis),
):
    await auth_service.logout(data.refresh_token, redis)
    await audit_service.log_event(
        AuditAction.LOGOUT,
        ip_address=_ip(request),
    )


@router.get("/me", response_model=UserProfile)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserProfile)
async def update_me(
    data: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await auth_service.update_me(str(current_user.id), data, db)
