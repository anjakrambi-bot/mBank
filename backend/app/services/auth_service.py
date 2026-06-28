import uuid

import redis.asyncio as aioredis
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.enums.role import UserRole
from app.models.audit_log import AuditAction
from app.models.user import User
from app.schemas.auth import (
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    TokenResponse,
)
from app.services import account_service, audit_service

_REFRESH_TTL = settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 3600


def _refresh_key(family_id: str) -> str:
    return f"refresh:{family_id}"


async def register(
    data: RegisterRequest,
    db: AsyncSession,
    redis: aioredis.Redis,
) -> TokenResponse:
    existing = await db.execute(select(User).where(User.email == data.email))
    if existing.scalar_one_or_none():
        # FR-AUTH-3: generic error — don't reveal email existence
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Registration failed")

    user = User(
        email=data.email,
        password_hash=hash_password(data.password),
        full_name=data.full_name,
        role=UserRole.CUSTOMER,
    )
    db.add(user)
    await db.flush()  # get user.id before creating the account

    # FR-ACC-1: default checking account on registration (logic lives in account_service)
    await account_service.create_default_account(user.id, db)

    # Issue tokens before committing so that a Redis failure rolls back the DB transaction
    tokens = await _issue_tokens(user, redis)

    await db.commit()
    await db.refresh(user)

    return tokens


async def login(
    data: LoginRequest,
    db: AsyncSession,
    redis: aioredis.Redis,
) -> TokenResponse:
    result = await db.execute(select(User).where(User.email == data.email))
    user = result.scalar_one_or_none()

    # FR-AUTH-3: same generic error for wrong email or wrong password
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated")

    return await _issue_tokens(user, redis)


async def refresh_tokens(
    refresh_token: str,
    db: AsyncSession,
    redis: aioredis.Redis,
    ip_address: str | None = None,
) -> TokenResponse:
    try:
        payload = decode_token(refresh_token)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

    if payload.get("type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

    family_id: str = payload["family_id"]
    jti: str = payload["jti"]
    user_id: str = payload["sub"]

    stored_jti = await redis.get(_refresh_key(family_id))

    if stored_jti != jti:
        # FR-SEC-2: token reuse — revoke entire session family
        await redis.delete(_refresh_key(family_id))
        await audit_service.log_event(
            AuditAction.TOKEN_REUSE,
            actor_id=user_id,
            ip_address=ip_address,
            detail=f"family:{family_id}",
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token reuse detected — session revoked",
        )

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

    # FR-SEC-1: rotate — issue new tokens under the same family
    await redis.delete(_refresh_key(family_id))
    return await _issue_tokens(user, redis, family_id=family_id)


async def logout(refresh_token: str, redis: aioredis.Redis) -> None:
    try:
        payload = decode_token(refresh_token)
        family_id = payload.get("family_id")
        if family_id:
            await redis.delete(_refresh_key(family_id))
    except ValueError:
        pass  # already invalid — nothing to revoke


async def get_me(user_id: str, db: AsyncSession) -> User:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


async def update_me(
    user_id: str,
    data: ProfileUpdateRequest,
    db: AsyncSession,
) -> User:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if data.full_name is not None:
        user.full_name = data.full_name

    await db.commit()
    await db.refresh(user)
    return user


async def _issue_tokens(
    user: User,
    redis: aioredis.Redis,
    family_id: str | None = None,
) -> TokenResponse:
    if family_id is None:
        family_id = str(uuid.uuid4())

    access_token = create_access_token(str(user.id), user.role.value)
    refresh_token, jti = create_refresh_token(str(user.id), family_id)

    await redis.set(_refresh_key(family_id), jti, ex=_REFRESH_TTL)

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)
