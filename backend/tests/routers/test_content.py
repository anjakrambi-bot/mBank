"""
Tests for FR-CMS: Financial-education / Content Hub

Covers:
  FR-CMS-2        customer can list published articles
  FR-CMS-2        customer can view a published article detail
  FR-CMS-4 (neg)  customer cannot create articles → 403
  FR-CMS-4 (neg)  customer cannot update articles → 403
  FR-CMS-4 (neg)  customer cannot delete articles → 403
  FR-CMS-1        admin can create a draft article
  FR-CMS-1        admin can publish an article via update
  FR-CMS-1        admin can update article fields
  FR-CMS-1        admin can delete an article
  FR-CMS-2 (neg)  customer cannot see DRAFT articles
  Auth guard      unauthenticated requests are rejected
"""

import io
import pytest
from httpx import AsyncClient

REGISTER_URL = "/api/auth/register"
LOGIN_URL    = "/api/auth/login"
CONTENT_URL  = "/api/content"

ALICE = {"full_name": "Alice Learn", "email": "alice_cms@example.com", "password": "Secure123"}
ADMIN = {"full_name": "Admin CMS",  "email": "admin_cms@example.com",  "password": "Admin1234"}


# ── helpers ───────────────────────────────────────────────────────────────────

async def _register_and_token(client: AsyncClient, payload: dict) -> str:
    r = await client.post(REGISTER_URL, json=payload)
    assert r.status_code == 201, r.text
    return r.json()["access_token"]


async def _auth_header(client: AsyncClient, payload: dict) -> dict:
    r = await client.post(LOGIN_URL, json={"email": payload["email"], "password": payload["password"]})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


async def _make_admin(db, email: str):
    from sqlalchemy import update
    from app.models.user import User
    from app.enums.role import UserRole
    await db.execute(update(User).where(User.email == email).values(role=UserRole.ADMIN))
    await db.commit()


async def _create_article(client: AsyncClient, headers: dict, **overrides) -> dict:
    payload = {
        "title": "Understanding Inflation",
        "summary": "A brief intro to inflation.",
        "body": "Inflation is the rate at which prices rise over time.",
        "status": "DRAFT",
        **overrides,
    }
    r = await client.post(CONTENT_URL, json=payload, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


# ── auth guard ────────────────────────────────────────────────────────────────

async def test_list_articles_requires_auth(client: AsyncClient):
    r = await client.get(CONTENT_URL)
    assert r.status_code == 403


# ── FR-CMS-4 (negative): RBAC — customers cannot write ───────────────────────

async def test_customer_cannot_create_article(client: AsyncClient):
    token = await _register_and_token(client, ALICE)
    headers = {"Authorization": f"Bearer {token}"}
    r = await client.post(
        CONTENT_URL,
        json={"title": "Hack", "body": "Attempted", "status": "PUBLISHED"},
        headers=headers,
    )
    assert r.status_code == 403


async def test_customer_cannot_update_article(client: AsyncClient, db):
    await _register_and_token(client, ALICE)
    await _register_and_token(client, ADMIN)
    await _make_admin(db, ADMIN["email"])

    admin_h = await _auth_header(client, ADMIN)
    alice_h = await _auth_header(client, ALICE)

    article = await _create_article(client, admin_h)
    r = await client.put(
        f"{CONTENT_URL}/{article['id']}",
        json={"title": "Stolen"},
        headers=alice_h,
    )
    assert r.status_code == 403


async def test_customer_cannot_delete_article(client: AsyncClient, db):
    await _register_and_token(client, ALICE)
    await _register_and_token(client, ADMIN)
    await _make_admin(db, ADMIN["email"])

    admin_h = await _auth_header(client, ADMIN)
    alice_h = await _auth_header(client, ALICE)

    article = await _create_article(client, admin_h)
    r = await client.delete(f"{CONTENT_URL}/{article['id']}", headers=alice_h)
    assert r.status_code == 403


# ── FR-CMS-1: admin CRUD ──────────────────────────────────────────────────────

async def test_admin_can_create_draft_article(client: AsyncClient, db):
    await _register_and_token(client, ADMIN)
    await _make_admin(db, ADMIN["email"])
    admin_h = await _auth_header(client, ADMIN)

    article = await _create_article(client, admin_h)
    assert article["status"] == "DRAFT"
    assert article["title"] == "Understanding Inflation"
    assert article["slug"] != ""
    assert article["published_at"] is None


async def test_admin_can_publish_article(client: AsyncClient, db):
    await _register_and_token(client, ADMIN)
    await _make_admin(db, ADMIN["email"])
    admin_h = await _auth_header(client, ADMIN)

    article = await _create_article(client, admin_h)
    r = await client.put(
        f"{CONTENT_URL}/{article['id']}",
        json={"status": "PUBLISHED"},
        headers=admin_h,
    )
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "PUBLISHED"
    assert body["published_at"] is not None


async def test_admin_can_update_article_fields(client: AsyncClient, db):
    await _register_and_token(client, ADMIN)
    await _make_admin(db, ADMIN["email"])
    admin_h = await _auth_header(client, ADMIN)

    article = await _create_article(client, admin_h)
    r = await client.put(
        f"{CONTENT_URL}/{article['id']}",
        json={"title": "Updated Title", "summary": "New summary"},
        headers=admin_h,
    )
    assert r.status_code == 200
    body = r.json()
    assert body["title"] == "Updated Title"
    assert body["summary"] == "New summary"


async def test_admin_can_delete_article(client: AsyncClient, db):
    await _register_and_token(client, ALICE)
    await _register_and_token(client, ADMIN)
    await _make_admin(db, ADMIN["email"])

    admin_h = await _auth_header(client, ADMIN)
    alice_h = await _auth_header(client, ALICE)

    article = await _create_article(client, admin_h, status="PUBLISHED")
    r_del = await client.delete(f"{CONTENT_URL}/{article['id']}", headers=admin_h)
    assert r_del.status_code == 204

    r_get = await client.get(f"{CONTENT_URL}/{article['slug']}", headers=alice_h)
    assert r_get.status_code == 404


# ── FR-CMS-2: customer reads published content ───────────────────────────────

async def test_customer_sees_only_published_articles(client: AsyncClient, db):
    await _register_and_token(client, ALICE)
    await _register_and_token(client, ADMIN)
    await _make_admin(db, ADMIN["email"])

    admin_h = await _auth_header(client, ADMIN)
    alice_h = await _auth_header(client, ALICE)

    pub = await _create_article(client, admin_h, title="Pub Article CMS", status="PUBLISHED")
    await _create_article(client, admin_h, title="Draft Article CMS", status="DRAFT")

    r = await client.get(CONTENT_URL, headers=alice_h)
    assert r.status_code == 200
    titles = [a["title"] for a in r.json()["articles"]]
    assert pub["title"] in titles
    assert "Draft Article CMS" not in titles


async def test_customer_cannot_see_draft_by_slug(client: AsyncClient, db):
    await _register_and_token(client, ALICE)
    await _register_and_token(client, ADMIN)
    await _make_admin(db, ADMIN["email"])

    admin_h = await _auth_header(client, ADMIN)
    alice_h = await _auth_header(client, ALICE)

    draft = await _create_article(client, admin_h, title="Secret Draft CMS", status="DRAFT")
    r = await client.get(f"{CONTENT_URL}/{draft['slug']}", headers=alice_h)
    assert r.status_code == 404


async def test_admin_sees_all_articles_including_drafts(client: AsyncClient, db):
    await _register_and_token(client, ADMIN)
    await _make_admin(db, ADMIN["email"])
    admin_h = await _auth_header(client, ADMIN)

    pub   = await _create_article(client, admin_h, title="Admin Pub CMS",   status="PUBLISHED")
    draft = await _create_article(client, admin_h, title="Admin Draft CMS", status="DRAFT")

    r = await client.get(CONTENT_URL, headers=admin_h)
    assert r.status_code == 200
    titles = [a["title"] for a in r.json()["articles"]]
    assert pub["title"] in titles
    assert draft["title"] in titles


async def test_customer_can_read_published_article_detail(client: AsyncClient, db):
    await _register_and_token(client, ALICE)
    await _register_and_token(client, ADMIN)
    await _make_admin(db, ADMIN["email"])

    admin_h = await _auth_header(client, ADMIN)
    alice_h = await _auth_header(client, ALICE)

    article = await _create_article(
        client, admin_h,
        title="Budgeting 101 CMS",
        body="Track every dollar you spend.",
        status="PUBLISHED",
    )
    r = await client.get(f"{CONTENT_URL}/{article['slug']}", headers=alice_h)
    assert r.status_code == 200
    body = r.json()
    assert body["title"] == "Budgeting 101 CMS"
    assert "Track every dollar" in body["body"]


# ── slug uniqueness ───────────────────────────────────────────────────────────

async def test_duplicate_title_gets_unique_slug(client: AsyncClient, db):
    await _register_and_token(client, ADMIN)
    await _make_admin(db, ADMIN["email"])
    admin_h = await _auth_header(client, ADMIN)

    a1 = await _create_article(client, admin_h, title="Same Title CMS")
    a2 = await _create_article(client, admin_h, title="Same Title CMS")
    assert a1["slug"] != a2["slug"]


# ── media upload RBAC ─────────────────────────────────────────────────────────

async def test_customer_cannot_upload_media(client: AsyncClient):
    token = await _register_and_token(client, ALICE)
    headers = {"Authorization": f"Bearer {token}"}
    fake_file = io.BytesIO(b"\xff\xd8\xff\xe0fake jpeg content")
    r = await client.post(
        f"{CONTENT_URL}/media",
        files={"file": ("test.jpg", fake_file, "image/jpeg")},
        headers=headers,
    )
    assert r.status_code == 403
