"""
Tests for FR-ACC: Accounts & Balances

Covers:
  - FR-ACC-2.1  list own accounts
  - FR-ACC-2.3  IDOR: cannot see another user's account
  - FR-ACC-1.2  account numbers are unique
  - FR-ACC-1.1  default account created on registration
  - FR-ACC-4.2/3 freeze/unfreeze (admin only)
  - FR-ACC-4.4  frozen account blocks outgoing transfers (status check)
  - FR-ACC-1.4  open additional account (savings)
  - FR-ACC-1.5  reject duplicate account type
  - FR-RBAC-2   customer cannot call admin endpoints
"""

import pytest
from httpx import AsyncClient

REGISTER_URL = "/api/auth/register"
LOGIN_URL = "/api/auth/login"
ACCOUNTS_URL = "/api/accounts"

ALICE = {"full_name": "Alice Test", "email": "alice_acc@example.com", "password": "Secure123"}
BOB = {"full_name": "Bob Test", "email": "bob_acc@example.com", "password": "Secure123"}
ADMIN = {"full_name": "Admin Test", "email": "admin_acc@example.com", "password": "Admin1234"}


# ── helpers ───────────────────────────────────────────────────────────────────

async def _register_and_tokens(client: AsyncClient, payload: dict) -> dict:
    r = await client.post(REGISTER_URL, json=payload)
    assert r.status_code == 201, r.text
    return r.json()


async def _auth_header(client: AsyncClient, payload: dict) -> dict:
    r = await client.post(LOGIN_URL, json={"email": payload["email"], "password": payload["password"]})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


async def _make_admin(db, email: str):
    """Directly promote a user to ADMIN in the DB."""
    from sqlalchemy import update
    from app.models.user import User
    from app.enums.role import UserRole
    await db.execute(update(User).where(User.email == email).values(role=UserRole.ADMIN))
    await db.commit()


# ── FR-ACC-1.1: default account on registration ───────────────────────────────

async def test_register_creates_default_account(client: AsyncClient):
    tokens = await _register_and_tokens(client, ALICE)
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}
    r = await client.get(ACCOUNTS_URL, headers=headers)
    assert r.status_code == 200
    body = r.json()
    assert len(body["accounts"]) == 1
    assert body["accounts"][0]["type"] == "CHECKING"
    assert body["accounts"][0]["status"] == "ACTIVE"
    assert float(body["accounts"][0]["balance"]) == 0.0


# ── FR-ACC-3.1 / FR-ACC-3.4: precision and money conservation ─────────────────

async def test_initial_balance_is_zero(client: AsyncClient):
    tokens = await _register_and_tokens(client, {"full_name": "Zero Test", "email": "zero@test.com", "password": "Secure123"})
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}
    r = await client.get(ACCOUNTS_URL, headers=headers)
    assert r.json()["total_balance"] == "0.0000"


# ── FR-ACC-1.2: unique account numbers ────────────────────────────────────────

async def test_account_numbers_are_unique(client: AsyncClient):
    t1 = await _register_and_tokens(client, {"full_name": "U1", "email": "unique1@test.com", "password": "Secure123"})
    t2 = await _register_and_tokens(client, {"full_name": "U2", "email": "unique2@test.com", "password": "Secure123"})

    h1 = {"Authorization": f"Bearer {t1['access_token']}"}
    h2 = {"Authorization": f"Bearer {t2['access_token']}"}

    r1 = await client.get(ACCOUNTS_URL, headers=h1)
    r2 = await client.get(ACCOUNTS_URL, headers=h2)

    acc1_number = r1.json()["accounts"][0]["account_number"]
    acc2_number = r2.json()["accounts"][0]["account_number"]
    assert acc1_number != acc2_number


# ── FR-ACC-2.3 / FR-RBAC-3: IDOR — customer cannot see another's account ──────

async def test_account_list_returns_only_own_accounts(client: AsyncClient):
    """Alice and Bob each see exactly their own account, never the other's."""
    await _register_and_tokens(client, ALICE)
    await _register_and_tokens(client, BOB)

    alice_header = await _auth_header(client, ALICE)
    bob_header = await _auth_header(client, BOB)

    alice_r = await client.get(ACCOUNTS_URL, headers=alice_header)
    bob_r = await client.get(ACCOUNTS_URL, headers=bob_header)

    alice_ids = {a["id"] for a in alice_r.json()["accounts"]}
    bob_ids = {a["id"] for a in bob_r.json()["accounts"]}
    assert alice_ids.isdisjoint(bob_ids), "IDOR: accounts leaked between users"


async def test_account_detail_idor_returns_403(client: AsyncClient, db):
    """Alice requests Bob's account_id — must get 403, not 404 or 200."""
    await _register_and_tokens(client, ALICE)
    await _register_and_tokens(client, BOB)

    alice_header = await _auth_header(client, ALICE)
    bob_header = await _auth_header(client, BOB)

    bob_accounts = (await client.get(ACCOUNTS_URL, headers=bob_header)).json()["accounts"]
    bob_account_id = bob_accounts[0]["id"]

    r = await client.get(f"{ACCOUNTS_URL}/{bob_account_id}", headers=alice_header)
    assert r.status_code == 403, "IDOR: Alice accessed Bob's account"


# ── FR-ACC-4.2 / FR-ACC-4.3: freeze / unfreeze (admin only) ──────────────────

async def test_freeze_requires_admin(client: AsyncClient, db):
    """A customer calling the freeze endpoint must receive 403."""
    tokens = await _register_and_tokens(client, ALICE)
    alice_header = {"Authorization": f"Bearer {tokens['access_token']}"}

    accounts = (await client.get(ACCOUNTS_URL, headers=alice_header)).json()["accounts"]
    account_id = accounts[0]["id"]

    r = await client.post(f"/api/admin/{account_id}/freeze", headers=alice_header)
    assert r.status_code == 403


async def test_admin_can_freeze_and_unfreeze(client: AsyncClient, db):
    """Admin freezes Alice's account, then unfreezes it."""
    await _register_and_tokens(client, ALICE)
    await _register_and_tokens(client, ADMIN)
    await _make_admin(db, ADMIN["email"])

    alice_header = await _auth_header(client, ALICE)
    admin_header = await _auth_header(client, ADMIN)

    account_id = (await client.get(ACCOUNTS_URL, headers=alice_header)).json()["accounts"][0]["id"]

    # freeze
    r_freeze = await client.post(f"/api/admin/{account_id}/freeze", headers=admin_header)
    assert r_freeze.status_code == 200
    assert r_freeze.json()["status"] == "FROZEN"

    # verify via detail
    r_detail = await client.get(f"{ACCOUNTS_URL}/{account_id}", headers=alice_header)
    assert r_detail.json()["status"] == "FROZEN"

    # unfreeze
    r_unfreeze = await client.post(f"/api/admin/{account_id}/unfreeze", headers=admin_header)
    assert r_unfreeze.status_code == 200
    assert r_unfreeze.json()["status"] == "ACTIVE"


async def test_freeze_already_frozen_returns_409(client: AsyncClient, db):
    await _register_and_tokens(client, ALICE)
    await _register_and_tokens(client, ADMIN)
    await _make_admin(db, ADMIN["email"])

    alice_header = await _auth_header(client, ALICE)
    admin_header = await _auth_header(client, ADMIN)
    account_id = (await client.get(ACCOUNTS_URL, headers=alice_header)).json()["accounts"][0]["id"]

    await client.post(f"/api/admin/{account_id}/freeze", headers=admin_header)
    r = await client.post(f"/api/admin/{account_id}/freeze", headers=admin_header)
    assert r.status_code == 409


# ── FR-ACC-1.4 / FR-ACC-1.5: open additional account ─────────────────────────

async def test_open_savings_account(client: AsyncClient):
    tokens = await _register_and_tokens(client, ALICE)
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    r = await client.post(ACCOUNTS_URL, json={"type": "SAVINGS"}, headers=headers)
    assert r.status_code == 201
    assert r.json()["type"] == "SAVINGS"
    assert r.json()["status"] == "ACTIVE"

    # now two accounts
    list_r = await client.get(ACCOUNTS_URL, headers=headers)
    assert len(list_r.json()["accounts"]) == 2


async def test_open_duplicate_account_type_rejected(client: AsyncClient):
    tokens = await _register_and_tokens(client, ALICE)
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    # already has CHECKING from registration
    r = await client.post(ACCOUNTS_URL, json={"type": "CHECKING"}, headers=headers)
    assert r.status_code == 409


# ── auth guard ────────────────────────────────────────────────────────────────

async def test_list_accounts_requires_auth(client: AsyncClient):
    r = await client.get(ACCOUNTS_URL)
    assert r.status_code == 403


# ── admin list user accounts ──────────────────────────────────────────────────

async def test_admin_can_list_any_user_accounts(client: AsyncClient, db):
    await _register_and_tokens(client, ALICE)
    await _register_and_tokens(client, ADMIN)
    await _make_admin(db, ADMIN["email"])

    admin_header = await _auth_header(client, ADMIN)

    # get Alice's user id via her own endpoint
    alice_header = await _auth_header(client, ALICE)
    alice_me = (await client.get("/api/auth/me", headers=alice_header)).json()
    alice_id = alice_me["id"]

    r = await client.get(f"/api/admin/users/{alice_id}/accounts", headers=admin_header)
    assert r.status_code == 200
    assert len(r.json()["accounts"]) >= 1


async def test_customer_cannot_list_other_user_accounts_via_admin(client: AsyncClient):
    tokens = await _register_and_tokens(client, ALICE)
    alice_header = {"Authorization": f"Bearer {tokens['access_token']}"}

    r = await client.get("/api/admin/users/00000000-0000-0000-0000-000000000001/accounts", headers=alice_header)
    assert r.status_code == 403
