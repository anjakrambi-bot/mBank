"""
Card API tests — happy paths + negative tests (IDOR, RBAC, state-machine).

Requires: conftest.py fixtures (client, db, mock_redis).
Run against a dedicated test database (mbank_test).
"""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.enums.card import CardBrand, CardStatus

pytestmark = pytest.mark.asyncio


# ── helpers ──────────────────────────────────────────────────────────────────

async def _register_and_login(client: AsyncClient, email: str, password: str = "Str0ng!Pass") -> str:
    """Register a customer and return the access token."""
    resp = await client.post("/api/auth/register", json={
        "email": email, "password": password, "full_name": "Test User"
    })
    assert resp.status_code == 201
    return resp.json()["access_token"]


async def _get_account_id(client: AsyncClient, token: str) -> str:
    resp = await client.get("/api/accounts", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    return resp.json()["accounts"][0]["id"]


async def _issue_card(client: AsyncClient, token: str, account_id: str, brand: str = "VISA") -> dict:
    resp = await client.post(
        f"/api/accounts/{account_id}/cards",
        json={"brand": brand},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 201
    return resp.json()


# ── list cards ────────────────────────────────────────────────────────────────

async def test_list_cards_empty(client: AsyncClient):
    token = await _register_and_login(client, "list_empty@test.com")
    resp = await client.get("/api/cards", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    assert resp.json()["cards"] == []


async def test_list_cards_requires_auth(client: AsyncClient):
    resp = await client.get("/api/cards")
    assert resp.status_code == 403


# ── issue card ────────────────────────────────────────────────────────────────

async def test_issue_card_success(client: AsyncClient):
    token = await _register_and_login(client, "issue_ok@test.com")
    account_id = await _get_account_id(client, token)

    card = await _issue_card(client, token, account_id)

    assert card["brand"] == "VISA"
    assert len(card["last4"]) == 4
    assert card["status"] == "ACTIVE"
    assert card["account_id"] == account_id


async def test_issue_card_mastercard(client: AsyncClient):
    token = await _register_and_login(client, "issue_mc@test.com")
    account_id = await _get_account_id(client, token)

    card = await _issue_card(client, token, account_id, brand="MASTERCARD")
    assert card["brand"] == "MASTERCARD"


async def test_issue_card_appears_in_list(client: AsyncClient):
    token = await _register_and_login(client, "issue_list@test.com")
    account_id = await _get_account_id(client, token)
    await _issue_card(client, token, account_id)

    resp = await client.get("/api/cards", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    assert len(resp.json()["cards"]) == 1


async def test_issue_card_max_limit(client: AsyncClient):
    """Cannot exceed 3 active cards per account."""
    token = await _register_and_login(client, "max_cards@test.com")
    account_id = await _get_account_id(client, token)

    for _ in range(3):
        await _issue_card(client, token, account_id)

    resp = await client.post(
        f"/api/accounts/{account_id}/cards",
        json={"brand": "VISA"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 409


async def test_issue_card_wrong_account(client: AsyncClient):
    """Cannot issue a card on another user's account (IDOR — must return 403)."""
    token_a = await _register_and_login(client, "idor_issue_a@test.com")
    token_b = await _register_and_login(client, "idor_issue_b@test.com")
    account_a = await _get_account_id(client, token_a)

    resp = await client.post(
        f"/api/accounts/{account_a}/cards",
        json={"brand": "VISA"},
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp.status_code == 403


# ── get card ──────────────────────────────────────────────────────────────────

async def test_get_card_success(client: AsyncClient):
    token = await _register_and_login(client, "get_card@test.com")
    account_id = await _get_account_id(client, token)
    card = await _issue_card(client, token, account_id)

    resp = await client.get(f"/api/cards/{card['id']}", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    assert resp.json()["id"] == card["id"]


async def test_get_card_idor(client: AsyncClient):
    """User B cannot fetch User A's card — must return 403 (no IDOR)."""
    token_a = await _register_and_login(client, "idor_get_a@test.com")
    token_b = await _register_and_login(client, "idor_get_b@test.com")
    account_a = await _get_account_id(client, token_a)
    card_a = await _issue_card(client, token_a, account_a)

    resp = await client.get(
        f"/api/cards/{card_a['id']}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp.status_code == 403


# ── freeze / unfreeze ─────────────────────────────────────────────────────────

async def test_freeze_card(client: AsyncClient):
    token = await _register_and_login(client, "freeze@test.com")
    account_id = await _get_account_id(client, token)
    card = await _issue_card(client, token, account_id)

    resp = await client.post(
        f"/api/cards/{card['id']}/freeze",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "FROZEN"


async def test_unfreeze_card(client: AsyncClient):
    token = await _register_and_login(client, "unfreeze@test.com")
    account_id = await _get_account_id(client, token)
    card = await _issue_card(client, token, account_id)

    await client.post(f"/api/cards/{card['id']}/freeze", headers={"Authorization": f"Bearer {token}"})

    resp = await client.post(
        f"/api/cards/{card['id']}/unfreeze",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "ACTIVE"


async def test_freeze_already_frozen(client: AsyncClient):
    token = await _register_and_login(client, "freeze_dup@test.com")
    account_id = await _get_account_id(client, token)
    card = await _issue_card(client, token, account_id)

    await client.post(f"/api/cards/{card['id']}/freeze", headers={"Authorization": f"Bearer {token}"})
    resp = await client.post(
        f"/api/cards/{card['id']}/freeze",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 409


async def test_freeze_card_idor(client: AsyncClient):
    """User B cannot freeze User A's card."""
    token_a = await _register_and_login(client, "freeze_idor_a@test.com")
    token_b = await _register_and_login(client, "freeze_idor_b@test.com")
    account_a = await _get_account_id(client, token_a)
    card_a = await _issue_card(client, token_a, account_a)

    resp = await client.post(
        f"/api/cards/{card_a['id']}/freeze",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp.status_code == 403


# ── cancel ────────────────────────────────────────────────────────────────────

async def test_cancel_card(client: AsyncClient):
    token = await _register_and_login(client, "cancel@test.com")
    account_id = await _get_account_id(client, token)
    card = await _issue_card(client, token, account_id)

    resp = await client.post(
        f"/api/cards/{card['id']}/cancel",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "CANCELLED"


async def test_cancel_already_cancelled(client: AsyncClient):
    token = await _register_and_login(client, "cancel_dup@test.com")
    account_id = await _get_account_id(client, token)
    card = await _issue_card(client, token, account_id)

    await client.post(f"/api/cards/{card['id']}/cancel", headers={"Authorization": f"Bearer {token}"})
    resp = await client.post(
        f"/api/cards/{card['id']}/cancel",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 409


async def test_freeze_cancelled_card(client: AsyncClient):
    """Cannot freeze a cancelled card."""
    token = await _register_and_login(client, "freeze_cancelled@test.com")
    account_id = await _get_account_id(client, token)
    card = await _issue_card(client, token, account_id)

    await client.post(f"/api/cards/{card['id']}/cancel", headers={"Authorization": f"Bearer {token}"})
    resp = await client.post(
        f"/api/cards/{card['id']}/freeze",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 409


async def test_cancelled_card_not_counted_in_limit(client: AsyncClient):
    """Cancelled cards do not count toward the 3-card limit."""
    token = await _register_and_login(client, "limit_cancelled@test.com")
    account_id = await _get_account_id(client, token)

    for _ in range(3):
        card = await _issue_card(client, token, account_id)
        await client.post(f"/api/cards/{card['id']}/cancel", headers={"Authorization": f"Bearer {token}"})

    # After cancelling all 3, should be able to issue again
    resp = await client.post(
        f"/api/accounts/{account_id}/cards",
        json={"brand": "VISA"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 201


# ── account-scoped listing ────────────────────────────────────────────────────

async def test_list_account_cards(client: AsyncClient):
    token = await _register_and_login(client, "acc_list@test.com")
    account_id = await _get_account_id(client, token)
    await _issue_card(client, token, account_id)

    resp = await client.get(
        f"/api/accounts/{account_id}/cards",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()["cards"]) == 1


async def test_list_account_cards_idor(client: AsyncClient):
    """User B cannot list User A's account cards."""
    token_a = await _register_and_login(client, "acc_idor_a@test.com")
    token_b = await _register_and_login(client, "acc_idor_b@test.com")
    account_a = await _get_account_id(client, token_a)

    resp = await client.get(
        f"/api/accounts/{account_a}/cards",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp.status_code == 403
