"""
Admin router tests — covers RBAC enforcement and the happy-path for every endpoint.
Dependencies (get_db, get_current_user) are overridden so no real DB is needed.
"""
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.enums.role import UserRole
from app.main import app
from app.models.audit_log import AuditAction
from app.schemas.admin import (
    AccountSummary,
    AdminStatsResponse,
    AuditLogListResponse,
    AuditLogResponse,
    UserDetail,
    UserListItem,
    UserListResponse,
)


# ── Helpers ───────────────────────────────────────────────────────────────────

def _mock_user(role: UserRole = UserRole.ADMIN):
    class _User:
        id = uuid.uuid4()
        email = "admin@test.com" if role == UserRole.ADMIN else "user@test.com"
        full_name = "Test User"
        is_active = True

        def __init__(self, r):
            self.role = r

    return _User(role)


def _override_auth(role: UserRole):
    """Return a dependency-override pair that injects a fake user."""
    from app.dependencies import get_current_user, require_admin

    user = _mock_user(role)

    async def _fake_user():
        return user

    async def _fake_admin():
        if role != UserRole.ADMIN:
            from fastapi import HTTPException, status
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
        return user

    return {get_current_user: _fake_user, require_admin: _fake_admin}


def _override_db():
    from app.dependencies import get_db
    mock_session = AsyncMock()

    async def _fake_db():
        yield mock_session

    return {get_db: _fake_db}


def _sample_user_item(role=UserRole.CUSTOMER):
    return UserListItem(
        id=uuid.uuid4(),
        email="jane@test.com",
        full_name="Jane Doe",
        role=role,
        is_active=True,
        created_at=datetime.now(timezone.utc),
    )


def _sample_stats():
    return AdminStatsResponse(
        total_users=10,
        active_users=8,
        total_accounts=15,
        recent_audit_events=42,
    )


def _sample_audit_log():
    return AuditLogResponse(
        id=uuid.uuid4(),
        action=AuditAction.LOGIN_SUCCESS,
        actor_id=None,
        actor_email=None,
        target_user_id=None,
        target_user_email=None,
        ip_address="127.0.0.1",
        detail="admin@test.com",
        created_at=datetime.now(timezone.utc),
    )


# ── RBAC: customer must not reach admin endpoints ──────────────────────────────

class TestAdminRBAC:
    def test_stats_requires_admin(self):
        app.dependency_overrides = {
            **_override_auth(UserRole.CUSTOMER),
            **_override_db(),
        }
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.get("/api/admin/stats")
        assert resp.status_code == 403
        app.dependency_overrides = {}

    def test_list_users_requires_admin(self):
        app.dependency_overrides = {
            **_override_auth(UserRole.CUSTOMER),
            **_override_db(),
        }
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.get("/api/admin/users")
        assert resp.status_code == 403
        app.dependency_overrides = {}

    def test_audit_logs_requires_admin(self):
        app.dependency_overrides = {
            **_override_auth(UserRole.CUSTOMER),
            **_override_db(),
        }
        with TestClient(app, raise_server_exceptions=False) as client:
            resp = client.get("/api/admin/audit-logs")
        assert resp.status_code == 403
        app.dependency_overrides = {}


# ── Stats ─────────────────────────────────────────────────────────────────────

class TestAdminStats:
    def test_returns_stats(self):
        app.dependency_overrides = {
            **_override_auth(UserRole.ADMIN),
            **_override_db(),
        }
        with patch(
            "app.routers.admin.admin_service.get_stats",
            new=AsyncMock(return_value=_sample_stats()),
        ):
            with TestClient(app) as client:
                resp = client.get("/api/admin/stats")
        assert resp.status_code == 200
        body = resp.json()
        assert body["total_users"] == 10
        assert body["active_users"] == 8
        assert body["total_accounts"] == 15
        app.dependency_overrides = {}


# ── User list ─────────────────────────────────────────────────────────────────

class TestAdminUsers:
    def _list_response(self):
        return UserListResponse(
            users=[_sample_user_item()],
            total=1,
            skip=0,
            limit=20,
        )

    def test_list_users(self):
        app.dependency_overrides = {
            **_override_auth(UserRole.ADMIN),
            **_override_db(),
        }
        with patch(
            "app.routers.admin.admin_service.list_users",
            new=AsyncMock(return_value=self._list_response()),
        ):
            with TestClient(app) as client:
                resp = client.get("/api/admin/users")
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 1
        assert len(body["users"]) == 1
        app.dependency_overrides = {}

    def test_get_user_detail(self):
        uid = uuid.uuid4()
        detail = UserDetail(
            id=uid,
            email="jane@test.com",
            full_name="Jane Doe",
            role=UserRole.CUSTOMER,
            is_active=True,
            created_at=datetime.now(timezone.utc),
            accounts=[
                AccountSummary(
                    id=uuid.uuid4(),
                    account_number="MB1234567890ABCDEF",
                    type="CHECKING",
                    currency="EUR",
                    balance=Decimal("1500.00"),
                    status="ACTIVE",
                )
            ],
        )
        app.dependency_overrides = {
            **_override_auth(UserRole.ADMIN),
            **_override_db(),
        }
        with patch(
            "app.routers.admin.admin_service.get_user",
            new=AsyncMock(return_value=detail),
        ):
            with TestClient(app) as client:
                resp = client.get(f"/api/admin/users/{uid}")
        assert resp.status_code == 200
        body = resp.json()
        assert body["email"] == "jane@test.com"
        assert len(body["accounts"]) == 1
        app.dependency_overrides = {}


# ── Set active ────────────────────────────────────────────────────────────────

class TestSetActive:
    def test_deactivate_user(self):
        uid = uuid.uuid4()
        deactivated = _sample_user_item()
        object.__setattr__(deactivated, "is_active", False)

        app.dependency_overrides = {
            **_override_auth(UserRole.ADMIN),
            **_override_db(),
        }
        with (
            patch(
                "app.routers.admin.admin_service.set_active",
                new=AsyncMock(return_value=deactivated),
            ),
            patch("app.routers.admin.audit_service.log_event", new=AsyncMock()),
        ):
            with TestClient(app) as client:
                resp = client.patch(
                    f"/api/admin/users/{uid}/active",
                    json={"is_active": False},
                )
        assert resp.status_code == 200
        app.dependency_overrides = {}

    def test_activate_user(self):
        uid = uuid.uuid4()
        activated = _sample_user_item()

        app.dependency_overrides = {
            **_override_auth(UserRole.ADMIN),
            **_override_db(),
        }
        with (
            patch(
                "app.routers.admin.admin_service.set_active",
                new=AsyncMock(return_value=activated),
            ),
            patch("app.routers.admin.audit_service.log_event", new=AsyncMock()),
        ):
            with TestClient(app) as client:
                resp = client.patch(
                    f"/api/admin/users/{uid}/active",
                    json={"is_active": True},
                )
        assert resp.status_code == 200
        app.dependency_overrides = {}


# ── Change role ───────────────────────────────────────────────────────────────

class TestChangeRole:
    def test_promote_to_admin(self):
        uid = uuid.uuid4()
        promoted = _sample_user_item(role=UserRole.ADMIN)

        app.dependency_overrides = {
            **_override_auth(UserRole.ADMIN),
            **_override_db(),
        }
        with (
            patch(
                "app.routers.admin.admin_service.change_role",
                new=AsyncMock(return_value=promoted),
            ),
            patch("app.routers.admin.audit_service.log_event", new=AsyncMock()),
        ):
            with TestClient(app) as client:
                resp = client.patch(
                    f"/api/admin/users/{uid}/role",
                    json={"role": "ADMIN"},
                )
        assert resp.status_code == 200
        assert resp.json()["role"] == "ADMIN"
        app.dependency_overrides = {}

    def test_invalid_role_returns_422(self):
        uid = uuid.uuid4()
        app.dependency_overrides = {
            **_override_auth(UserRole.ADMIN),
            **_override_db(),
        }
        with TestClient(app) as client:
            resp = client.patch(
                f"/api/admin/users/{uid}/role",
                json={"role": "SUPERUSER"},
            )
        assert resp.status_code == 422
        app.dependency_overrides = {}


# ── Audit log ─────────────────────────────────────────────────────────────────

class TestAuditLog:
    def test_list_audit_logs(self):
        log_resp = AuditLogListResponse(
            logs=[_sample_audit_log()],
            total=1,
            skip=0,
            limit=50,
        )
        app.dependency_overrides = {
            **_override_auth(UserRole.ADMIN),
            **_override_db(),
        }
        with patch(
            "app.routers.admin.admin_service.list_audit_logs",
            new=AsyncMock(return_value=log_resp),
        ):
            with TestClient(app) as client:
                resp = client.get("/api/admin/audit-logs")
        assert resp.status_code == 200
        body = resp.json()
        assert body["total"] == 1
        assert body["logs"][0]["action"] == "LOGIN_SUCCESS"
        app.dependency_overrides = {}

    def test_filter_by_action(self):
        log_resp = AuditLogListResponse(logs=[], total=0, skip=0, limit=50)
        app.dependency_overrides = {
            **_override_auth(UserRole.ADMIN),
            **_override_db(),
        }
        with patch(
            "app.routers.admin.admin_service.list_audit_logs",
            new=AsyncMock(return_value=log_resp),
        ) as mock_svc:
            with TestClient(app) as client:
                resp = client.get("/api/admin/audit-logs?action=LOGIN_FAILED")
        assert resp.status_code == 200
        app.dependency_overrides = {}

    def test_invalid_action_filter_returns_422(self):
        app.dependency_overrides = {
            **_override_auth(UserRole.ADMIN),
            **_override_db(),
        }
        with TestClient(app) as client:
            resp = client.get("/api/admin/audit-logs?action=NONEXISTENT")
        assert resp.status_code == 422
        app.dependency_overrides = {}
