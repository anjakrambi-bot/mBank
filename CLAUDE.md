# CLAUDE.md

## Project
Simulated **M-Banking** web app for a college course (Advanced Web Technologies).
Educational only — no real money, banks, or customer PII; all data is generated/test data.
Goal: satisfy the project rubric (auth + roles, multimedia, banking logic, testing, docs,
accessibility, advanced security/performance).

## Stack
- **Frontend:** React 18 + Vite, react-router-dom, Redux Toolkit, axios/fetch,
  React Testing Library + Playwright, PWA/Service Worker.
- **Backend:** FastAPI, SQLAlchemy 2.0 + Alembic, PostgreSQL, Redis, Celery + Beat.
- **Auth:** JWT (python-jose) access + rotating refresh, `passlib[argon2]` hashing,
  `pyotp` TOTP 2FA.

## Commands  ← replace with the real scripts once they exist
Prerequisites: PostgreSQL and Redis installed and running locally; Python 3.11+ and Node 18+.
```bash
# Backend — from /backend, inside a virtualenv
pip install -r requirements.txt
alembic upgrade head                                # run migrations
python -m app.seed                                  # seed demo data
uvicorn app.main:app --reload                       # API at http://localhost:8000 (docs at /docs)
celery -A app.core.celery worker --loglevel=info    # worker — separate terminal
celery -A app.core.celery beat --loglevel=info      # scheduler — separate terminal
pytest                                              # backend tests

# Frontend — from /frontend
npm install
npm run dev                                         # dev server
npm test                                            # frontend tests
npm run build                                       # production build
```
After seeding: 1 admin + 2 customer accounts exist (see the seed script for credentials).

## Architecture & conventions
- **Backend layering (strict):** `routers/` are thin and only call `services/`;
  **all business logic lives in `services/`**; `schemas/` = Pydantic I/O; `models/` = SQLAlchemy;
  plus `enums/`, `tasks/` (Celery), `utils/`, and `dependencies.py`
  (`get_db`, `get_current_user`, `require_role` / `require_admin`).
- **Frontend:** feature-based under `features/{domain}/` (components / hooks / schemas / services);
  thin `pages/`; shared UI in `components/ui/`; global state in `store/slices/`; routes in `router/`.
- Follow existing patterns and naming. Tests go in `__tests__/` (frontend) and `tests/` (backend).

## Hard rules — never violate

**Money & transfers**
- Money is `Numeric`/`Decimal` (or integer minor units). **Never `float`.**
- Transfers are atomic: one DB transaction + row lock (`with_for_update()`); debit and credit
  both commit or both roll back — never a partial transfer.
- Total money across all accounts must be conserved. Reject zero/negative amounts and
  insufficient funds. No negative balances (no implicit overdraft).

**Auth & access**
- Authorization is enforced **server-side** via dependencies on every protected endpoint.
  Never trust a role supplied by the client.
- No IDOR: always scope queries to `current_user`; never return a record by raw id without an
  ownership/role check.
- Refresh tokens rotate on every refresh; the old token is denylisted (Redis); reuse of a
  rotated token revokes the whole session family.
- When 2FA is enabled, login must require a valid TOTP or backup code. Backup codes are
  single-use and stored hashed.

**Uploads & secrets**
- Validate upload type + size; store outside the web root; reject SVG/HTML/executables;
  serve with safe content types.
- Never commit secrets — read everything from env.

**Testing**
- Every feature ships with tests, **including the negative test** for its failure case:
  concurrent-transfer double-spend, RBAC 403, IDOR, refresh-token reuse, 2FA bypass.

## Domain notes
- `accounts` hold balances — transfers and balance logic live here.
  `cards` are payment instruments linked to an account.
- `templates` = saved payees / transfer templates (beneficiaries).
- The multimedia requirement is satisfied by **KYC** (ID/document image upload + admin review)
  and the **content hub** (admin-managed articles with text + images + video) — not by
  decorative background video.
- Roles: `CUSTOMER`, `ADMIN` (optional `AUDITOR`). Admin handles user management, KYC review,
  content management, and account freeze.

## Reference
- Full feature list + acceptance/failure criteria: `docs/BACKLOG.md`
- Full folder tree: `docs/STRUCTURE.md`
- Build against the **acceptance criteria**. A feature is done only when its acceptance
  criteria pass and its negative test exists.
