import pytest
from httpx import AsyncClient
from app.core.config import settings

REGISTER_URL = "/api/auth/register"
LOGIN_URL = "/api/auth/login"
REFRESH_URL = "/api/auth/refresh"
LOGOUT_URL = "/api/auth/logout"
ME_URL = "/api/auth/me"

VALID_USER = {
    "full_name": "Test User",
    "email": "test@example.com",
    "password": "Secure123",
}


# ── helpers ──────────────────────────────────────────────────────────────────

async def _register(client: AsyncClient, payload: dict = VALID_USER) -> dict:
    r = await client.post(REGISTER_URL, json=payload)
    return r


async def _login(client: AsyncClient) -> dict:
    r = await client.post(LOGIN_URL, json={"email": VALID_USER["email"], "password": VALID_USER["password"]})
    return r.json()


# ── register ─────────────────────────────────────────────────────────────────

async def test_register_success(client: AsyncClient):
    r = await _register(client)
    assert r.status_code == 201
    body = r.json()
    assert "access_token" in body
    assert "refresh_token" in body
    assert body["token_type"] == "bearer"


async def test_register_duplicate_email(client: AsyncClient):
    await _register(client)
    r = await _register(client)
    assert r.status_code == 400
    # FR-AUTH-3: generic error, must not say "email already exists"
    assert "email" not in r.json()["detail"].lower()


async def test_register_weak_password(client: AsyncClient):
    r = await client.post(REGISTER_URL, json={**VALID_USER, "email": "x@x.com", "password": "weak"})
    assert r.status_code == 422


async def test_register_invalid_email(client: AsyncClient):
    r = await client.post(REGISTER_URL, json={**VALID_USER, "email": "not-an-email"})
    assert r.status_code == 422


# ── login ─────────────────────────────────────────────────────────────────────

async def test_login_success(client: AsyncClient):
    await _register(client)
    r = await client.post(LOGIN_URL, json={"email": VALID_USER["email"], "password": VALID_USER["password"]})
    assert r.status_code == 200
    assert "access_token" in r.json()


async def test_login_wrong_password(client: AsyncClient):
    await _register(client)
    r = await client.post(LOGIN_URL, json={"email": VALID_USER["email"], "password": "WrongPass1"})
    assert r.status_code == 401
    # FR-AUTH-3: same generic message as wrong email
    assert r.json()["detail"] == "Invalid credentials"


async def test_login_unknown_email(client: AsyncClient):
    r = await client.post(LOGIN_URL, json={"email": "nobody@x.com", "password": "Whatever1"})
    assert r.status_code == 401
    # FR-AUTH-3: must be the same message as wrong password
    assert r.json()["detail"] == "Invalid credentials"


# ── token refresh ─────────────────────────────────────────────────────────────

async def test_refresh_issues_new_tokens(client: AsyncClient):
    await _register(client)
    tokens = await _login(client)
    r = await client.post(REFRESH_URL, json={"refresh_token": tokens["refresh_token"]})
    assert r.status_code == 200
    new_tokens = r.json()
    assert new_tokens["access_token"] != tokens["access_token"]
    assert new_tokens["refresh_token"] != tokens["refresh_token"]


async def test_refresh_token_reuse_revokes_session(client: AsyncClient):
    """FR-SEC-2: reusing a rotated refresh token must invalidate the whole family."""
    await _register(client)
    tokens = await _login(client)
    old_rt = tokens["refresh_token"]

    # First refresh — valid
    r = await client.post(REFRESH_URL, json={"refresh_token": old_rt})
    assert r.status_code == 200

    # Second refresh with the SAME old token — reuse detected
    r2 = await client.post(REFRESH_URL, json={"refresh_token": old_rt})
    assert r2.status_code == 401


# ── logout ────────────────────────────────────────────────────────────────────

async def test_logout_invalidates_refresh_token(client: AsyncClient):
    await _register(client)
    tokens = await _login(client)
    rt = tokens["refresh_token"]

    r = await client.post(LOGOUT_URL, json={"refresh_token": rt})
    assert r.status_code == 204

    # Refresh after logout must fail
    r2 = await client.post(REFRESH_URL, json={"refresh_token": rt})
    assert r2.status_code == 401


# ── /me ───────────────────────────────────────────────────────────────────────

async def test_get_me_requires_auth(client: AsyncClient):
    r = await client.get(ME_URL)
    assert r.status_code == 403  # HTTPBearer returns 403 when no header


async def test_get_me_returns_profile(client: AsyncClient):
    await _register(client)
    tokens = await _login(client)
    r = await client.get(ME_URL, headers={"Authorization": f"Bearer {tokens['access_token']}"})
    assert r.status_code == 200
    body = r.json()
    assert body["email"] == VALID_USER["email"]
    assert body["role"] == "CUSTOMER"


async def test_get_me_invalid_token(client: AsyncClient):
    r = await client.get(ME_URL, headers={"Authorization": "Bearer garbage"})
    assert r.status_code == 401


# ── rate limiting ─────────────────────────────────────────────────────────────

async def test_login_rate_limit(client: AsyncClient):
    """FR-SEC-4: exceeding LOGIN_RATE_LIMIT attempts from the same IP returns 429."""
    await _register(client)
    bad_creds = {"email": VALID_USER["email"], "password": "WrongPass1"}

    for _ in range(settings.LOGIN_RATE_LIMIT):
        await client.post(LOGIN_URL, json=bad_creds)

    r = await client.post(LOGIN_URL, json=bad_creds)
    assert r.status_code == 429


# ── token-reuse audit ─────────────────────────────────────────────────────────

async def test_refresh_token_reuse_second_refresh_also_fails(client: AsyncClient):
    """FR-SEC-2: after reuse revokes the family, the new token from the first
    refresh is also invalidated."""
    await _register(client)
    tokens = await _login(client)
    old_rt = tokens["refresh_token"]

    # First refresh — valid, returns new tokens
    r1 = await client.post(REFRESH_URL, json={"refresh_token": old_rt})
    assert r1.status_code == 200
    new_rt = r1.json()["refresh_token"]

    # Reuse the old token — triggers family revocation
    r2 = await client.post(REFRESH_URL, json={"refresh_token": old_rt})
    assert r2.status_code == 401

    # New token from the first refresh must now also be invalid (family revoked)
    r3 = await client.post(REFRESH_URL, json={"refresh_token": new_rt})
    assert r3.status_code == 401
