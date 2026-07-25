# backend/tests/conftest.py
import pytest
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from database import Base, get_db
from main import app
from models import User
from services.auth import create_access_token

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"

test_engine = create_async_engine(TEST_DATABASE_URL)
TestSessionLocal = async_sessionmaker(test_engine, expire_on_commit=False)


@pytest.fixture(autouse=True)
async def setup_db():
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest.fixture
async def db_session():
    async with TestSessionLocal() as session:
        yield session


def _make_client(db_session, headers=None):
    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    return AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
        headers=headers or {},
    )


@pytest.fixture
async def client(db_session):
    """Anonymous client — no Authorization header."""
    async with _make_client(db_session) as c:
        yield c
    app.dependency_overrides.clear()


async def _create_user(db_session: AsyncSession, email: str, tier: str) -> User:
    user = User(email=email, password_hash="x", full_name="Test User", subscription_tier=tier)
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest.fixture
async def paid_user(db_session):
    return await _create_user(db_session, "paid@test.app", "operator")


@pytest.fixture
async def free_user(db_session):
    return await _create_user(db_session, "free@test.app", "free")


@pytest.fixture
async def paid_client(db_session, paid_user):
    """Client authenticated as an Operator-tier user."""
    token = create_access_token(paid_user.id, paid_user.email)
    async with _make_client(db_session, {"Authorization": f"Bearer {token}"}) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
async def free_client(db_session, free_user):
    """Client authenticated as a free-tier user."""
    token = create_access_token(free_user.id, free_user.email)
    async with _make_client(db_session, {"Authorization": f"Bearer {token}"}) as c:
        yield c
    app.dependency_overrides.clear()
