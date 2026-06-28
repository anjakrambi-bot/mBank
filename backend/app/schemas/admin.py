from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel

from app.enums.role import UserRole
from app.models.audit_log import AuditAction


class UserListItem(BaseModel):
    id: UUID
    email: str
    full_name: str
    role: UserRole
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AccountSummary(BaseModel):
    id: UUID
    account_number: str
    type: str
    currency: str
    balance: Decimal
    status: str

    model_config = {"from_attributes": True}


class UserDetail(BaseModel):
    id: UUID
    email: str
    full_name: str
    role: UserRole
    is_active: bool
    created_at: datetime
    accounts: list[AccountSummary] = []

    model_config = {"from_attributes": True}


class UserListResponse(BaseModel):
    users: list[UserListItem]
    total: int
    skip: int
    limit: int


class SetActiveRequest(BaseModel):
    is_active: bool


class ChangeRoleRequest(BaseModel):
    role: UserRole


class AuditLogResponse(BaseModel):
    id: UUID
    action: AuditAction
    actor_id: Optional[UUID]
    actor_email: Optional[str] = None
    target_user_id: Optional[UUID]
    target_user_email: Optional[str] = None
    ip_address: Optional[str]
    detail: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


class AuditLogListResponse(BaseModel):
    logs: list[AuditLogResponse]
    total: int
    skip: int
    limit: int


class AdminStatsResponse(BaseModel):
    total_users: int
    active_users: int
    total_accounts: int
    recent_audit_events: int
