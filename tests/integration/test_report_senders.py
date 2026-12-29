"""Officers act on reports; they do not send them."""

import os
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient
from main import app
from security.jwt import get_current_user
from sqlalchemy import func, select

from models.entities import CitizenReport

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_DATABASE_TESTS") != "1", reason="requires a migrated PostgreSQL/PostGIS database"
)


@pytest.mark.parametrize("role", ["AUTHORITY", "ADMIN"])
async def test_officers_cannot_send_reports(database, monkeypatch, role):
    officer = SimpleNamespace(id="demo-authority-user", role=role)
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: officer)
    count = select(func.count()).select_from(CitizenReport)
    before = await database.scalar(count)
    report = {
        "location": {"latitude": 19.87, "longitude": 75.35},
        "category": "WASTE_INCINERATION",
        "description": "Smoke from burning waste",
    }
    photo = {"filename": "smoke.jpg", "content_type": "image/jpeg", "size_bytes": 1000}
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        assert (await client.post("/api/v1/reports/", json=report)).status_code == 403
        assert (await client.post("/api/v1/reports/upload-url", json=photo)).status_code == 403
        assert (await client.get("/api/v1/reports/")).status_code == 200
    assert await database.scalar(count) == before
