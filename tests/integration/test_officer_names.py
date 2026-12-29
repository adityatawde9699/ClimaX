"""Staff names are shown to officers only."""

import os
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient
from main import app
from security.jwt import get_current_user
from test_demo_seed import seed_demo

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_DATABASE_TESTS") != "1", reason="requires a migrated PostgreSQL/PostGIS database"
)


@pytest.mark.parametrize(
    ("role", "organization", "status", "names"),
    [
        ("AUTHORITY", seed_demo.DEMO_ORG_ID, 200, ["ClimaX Demo Authority"]),
        ("AUTHORITY", "another-city", 200, []),
        ("CITIZEN", None, 403, None),
        (None, None, 401, None),
    ],
)
async def test_officer_names(database, monkeypatch, role, organization, status, names):
    await seed_demo.seed()
    if role:
        user = SimpleNamespace(id="someone", role=role, organization_id=organization)
        monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: user)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/v1/users/officers")
        public = (await client.get("/api/v1/incidents/")).text
    assert response.status_code == status
    if names is not None:
        assert [item["full_name"] for item in response.json()["data"]] == names
    assert "ClimaX Demo Authority" not in public
