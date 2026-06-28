"""
Audit logging service — writes to its own independent DB session so that
a failed main transaction does NOT prevent audit events from being saved,
and so that audit failures never propagate to callers.
"""
import logging
from uuid import UUID

from app.core.database import AsyncSessionLocal
from app.models.audit_log import AuditAction, AuditLog

logger = logging.getLogger(__name__)


async def log_event(
    action: AuditAction,
    *,
    actor_id: UUID | str | None = None,
    target_user_id: UUID | str | None = None,
    ip_address: str | None = None,
    detail: str | None = None,
) -> None:
    try:
        async with AsyncSessionLocal() as db:
            entry = AuditLog(
                action=action,
                actor_id=actor_id,
                target_user_id=target_user_id,
                ip_address=ip_address,
                detail=detail,
            )
            db.add(entry)
            await db.commit()
    except Exception:
        logger.exception("Failed to write audit log entry (action=%s)", action)
