"""Test database: a separate `scanner_test` database on the same Postgres, created on
demand, schema built from the ORM, every table truncated between tests."""
from __future__ import annotations

import os
from pathlib import Path

# The suite runs against its own made-up scanner (tests/fixtures/world), never against data/.
# Set before anything imports scanner.config: the vocabulary is read from the profile at import.
os.environ["DATA_DIR"] = str(Path(__file__).resolve().parent / "fixtures" / "world")
os.environ.setdefault("ENVIRONMENT", "test")

import asyncpg  # noqa: E402
import pytest  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine  # noqa: E402

TEST_URL = os.environ.get("TEST_DATABASE_URL", "postgresql+asyncpg://scanner:scanner@localhost:5441/scanner_test")
ADMIN_DSN = "postgresql://scanner:scanner@localhost:5441/postgres"
# Parsed from TEST_URL rather than hardcoded, so parallel worktrees running against their
# own TEST_DATABASE_URL (scanner_test_t5, scanner_test_t7, ...) each get their own database.
_TEST_DB_NAME = make_url(TEST_URL).database


async def _ensure_database() -> None:
    conn = await asyncpg.connect(ADMIN_DSN)
    try:
        exists = await conn.fetchval("SELECT 1 FROM pg_database WHERE datname=$1", _TEST_DB_NAME)
        if not exists:
            await conn.execute(f'CREATE DATABASE "{_TEST_DB_NAME}"')
    finally:
        await conn.close()


@pytest.fixture(scope="session")
async def engine():
    from scanner.db.models import Base

    await _ensure_database()
    eng = create_async_engine(TEST_URL)
    async with eng.begin() as conn:
        # Wholesale reset: a previous run may have left a differently-named
        # constraint behind, which drop_all cannot see.
        await conn.execute(text("DROP SCHEMA public CASCADE"))
        await conn.execute(text("CREATE SCHEMA public"))
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        await conn.run_sync(Base.metadata.create_all)
    yield eng
    await eng.dispose()


@pytest.fixture
async def db_session(engine):
    from scanner.db.models import Base

    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as session:
        yield session
    async with engine.begin() as conn:
        names = ", ".join(t.name for t in Base.metadata.sorted_tables)
        await conn.execute(text(f"TRUNCATE {names} CASCADE"))


@pytest.fixture
def session_factory(engine):
    return async_sessionmaker(engine, expire_on_commit=False)


@pytest.fixture(autouse=True)
def _mock_mode(monkeypatch):
    """Tests never spend money: a key in backend/.env must not flip them to live."""
    from scanner.api import auth
    from scanner.config import settings

    auth._failures.clear()
    monkeypatch.setattr(settings, "anthropic_api_key", None)
    monkeypatch.setattr(settings, "max_item_age_days", 60)
    monkeypatch.setattr(settings, "max_extractions_per_cycle", 1500)
