"""
Seed script — creates demo data for development.

Run from the backend directory:
    python -m app.seed

Credentials after seeding:
    admin@mbank.dev      / Admin1234
    alice@example.com    / Customer1
    bob@example.com      / Customer1
"""

import asyncio
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import settings
from app.core.security import hash_password
from app.enums.account_type import AccountStatus, AccountType
from app.enums.role import UserRole
from app.models import Account, User  # noqa: F401 — ensures all models are registered
from app.models.account import Account
from app.models.user import User


async def seed() -> None:
    engine = create_async_engine(settings.DATABASE_URL, echo=False)
    Session = async_sessionmaker(engine, expire_on_commit=False)

    async with Session() as db:
        # ── Admin ─────────────────────────────────────────────────────────────
        existing_admin = (await db.execute(select(User).where(User.email == "admin@mbank.dev"))).scalar_one_or_none()
        if not existing_admin:
            admin = User(
                email="admin@mbank.dev",
                password_hash=hash_password("Admin1234"),
                full_name="Bank Admin",
                role=UserRole.ADMIN,
            )
            db.add(admin)
            await db.flush()
            print(f"  Created admin: {admin.email}")
        else:
            print("  Admin already exists — skipping")

        # ── Customer 1: Alice ─────────────────────────────────────────────────
        existing_alice = (await db.execute(select(User).where(User.email == "alice@example.com"))).scalar_one_or_none()
        if not existing_alice:
            alice = User(
                email="alice@example.com",
                password_hash=hash_password("Customer1"),
                full_name="Alice Popovic",
                role=UserRole.CUSTOMER,
            )
            db.add(alice)
            await db.flush()

            alice_checking = Account(
                user_id=alice.id,
                account_number="MB" + "A1CE0001".ljust(16, "0"),
                type=AccountType.CHECKING,
                status=AccountStatus.ACTIVE,
                balance=Decimal("250000.00"),
            )
            alice_savings = Account(
                user_id=alice.id,
                account_number="MB" + "A1CE0002".ljust(16, "0"),
                type=AccountType.SAVINGS,
                status=AccountStatus.ACTIVE,
                balance=Decimal("50000.00"),
            )
            db.add(alice_checking)
            db.add(alice_savings)
            print(f"  Created customer: {alice.email} (checking + savings)")
        else:
            print("  Alice already exists — skipping")

        # ── Customer 2: Bob ───────────────────────────────────────────────────
        existing_bob = (await db.execute(select(User).where(User.email == "bob@example.com"))).scalar_one_or_none()
        if not existing_bob:
            bob = User(
                email="bob@example.com",
                password_hash=hash_password("Customer1"),
                full_name="Bob Jovanovic",
                role=UserRole.CUSTOMER,
            )
            db.add(bob)
            await db.flush()

            bob_checking = Account(
                user_id=bob.id,
                account_number="MB" + "B0B00001".ljust(16, "0"),
                type=AccountType.CHECKING,
                status=AccountStatus.ACTIVE,
                balance=Decimal("180000.00"),
            )
            db.add(bob_checking)
            print(f"  Created customer: {bob.email} (checking)")
        else:
            print("  Bob already exists — skipping")

        await db.commit()

    await engine.dispose()
    print("Seed complete.")


if __name__ == "__main__":
    print("Seeding database...")
    asyncio.run(seed())
