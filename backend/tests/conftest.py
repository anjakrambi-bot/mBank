import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from unittest.mock import AsyncMock

from app.core.database import Base
from app.dependencies import get_db, get_redis
from app.main import app

TEST_DB_URL = "postgresql+asyncpg://mbank_user:akramberger@localhost:5432/mbank_test"


@pytest.fixture(scope="session")
async def engine():
    eng = create_async_engine(TEST_DB_URL)
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield eng
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await eng.dispose()


@pytest.fixture
async def db(engine):
    Session = async_sessionmaker(engine, expire_on_commit=False)
    async with Session() as session:
        yield session
        await session.rollback()


@pytest.fixture
def mock_redis():
    store: dict = {}
    counters: dict = {}

    r = AsyncMock()
    r.get = AsyncMock(side_effect=lambda k: store.get(k))
    r.set = AsyncMock(side_effect=lambda k, v, ex=None: store.update({k: v}))
    r.delete = AsyncMock(side_effect=lambda k: store.pop(k, None))

    def _incr(k):
        counters[k] = counters.get(k, 0) + 1
        return counters[k]

    r.incr = AsyncMock(side_effect=_incr)
    r.expire = AsyncMock()  # no-op: counters don't expire in test memory

    return r, store, counters


@pytest.fixture
async def client(db, mock_redis):
    redis, _, _counters = mock_redis

    async def _db():
        yield db

    async def _redis():
        return redis

    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[get_redis] = _redis

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c

    app.dependency_overrides.clear()
