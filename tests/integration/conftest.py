"""Fixtures for tests that need PostgreSQL/PostGIS."""

import pytest
from integrations.cache import cache

from core.database import AsyncSessionLocal, engine


@pytest.fixture
async def database():
    async with AsyncSessionLocal() as session:
        yield session
    await engine.dispose()


@pytest.fixture
def memory_cache(monkeypatch):
    """Keep test results out of Redis, which other local processes share."""
    stored = {}

    async def get(key):
        return stored.get(key)

    async def store(key, value, ttl_seconds):
        stored[key] = value

    async def delete(pattern):
        stored.pop(pattern, None)

    monkeypatch.setattr(cache, "get", get)
    monkeypatch.setattr(cache, "set", store)
    monkeypatch.setattr(cache, "delete_pattern", delete)
    return stored
