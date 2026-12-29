"""The demo seed must be repeatable and must tell a story the app can measure."""

import importlib.util
import os
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient
from main import app
from security.jwt import get_current_user
from sqlalchemy import select

from core.config import settings
from models.entities import (
    Base,
    CitizenReport,
    Incident,
    Intervention,
    Organization,
    SensitiveSite,
    User,
)

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_DATABASE_TESTS") != "1", reason="requires a migrated PostgreSQL/PostGIS database"
)

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "seed-demo.py"
spec = importlib.util.spec_from_file_location("seed_demo", SCRIPT)
seed_demo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(seed_demo)


async def demo_rows(session) -> dict:
    rows = {}
    for table in Base.metadata.sorted_tables:
        if "id" not in table.columns:
            continue
        result = await session.execute(select(table).where(table.c.id.like("demo-%")))
        rows[table.name] = sorted(
            tuple(getattr(value, "desc", value) for value in row) for row in result
        ) if table.name != "users" else sorted((row.id, row.organization_id) for row in result)
    await session.rollback()
    return rows


async def test_seeding_again_restores_the_same_demo(database, memory_cache):
    now = datetime.now(UTC)
    await seed_demo.seed(now)
    first = await demo_rows(database)
    assert len(first["sensitive_sites"]) == 32

    # What a live walkthrough leaves behind.
    incident = await database.get(Incident, seed_demo.OPEN_INCIDENT_ID)
    incident.status = "DISPATCHED"
    database.add(
        Intervention(
            id="added-during-demo",
            incident_id=incident.id,
            intervention_type="ROAD_WATERING",
            dispatched_at=now,
            executing_agency="Crew",
            action_summary="Watering",
        )
    )
    await database.commit()

    await seed_demo.seed(now)
    database.expire_all()
    assert await demo_rows(database) == first
    assert await database.get(Intervention, "added-during-demo") is None


async def test_seeding_replaces_an_earlier_demo_city(database, memory_cache):
    await seed_demo.seed()
    database.add(
        Organization(
            id="demo-org-delhi",
            name="Old",
            jurisdiction_code="DL-DEMO",
            department="Old",
            contact_email="old@climax.demo",
        )
    )
    await database.flush()
    for incident_id in ("demo-incident-01", "made-by-a-person"):
        database.add(
            Incident(
                id=incident_id,
                organization_id="demo-org-delhi",
                title="Old",
                severity="HIGH",
                category="OTHER",
                latitude=28.6,
                longitude=77.3,
                geom="SRID=4326;POINT(77.3 28.6)",
            )
        )
    (await database.get(User, "demo-authority-user")).organization_id = "demo-org-delhi"
    await database.commit()

    await seed_demo.seed()
    database.expire_all()
    assert await database.get(Organization, "demo-org-delhi") is None
    assert await database.get(Incident, "demo-incident-01") is None
    kept = await database.get(Incident, "made-by-a-person")
    assert kept.organization_id == seed_demo.DEMO_ORG_ID
    user = await database.get(User, "demo-authority-user")
    assert user.organization_id == seed_demo.DEMO_ORG_ID
    await database.delete(kept)
    await database.commit()


async def test_the_story_is_measurable_and_visible(database, memory_cache):
    await seed_demo.seed()
    assert (await database.scalars(select(SensitiveSite.type).distinct())).all()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        incident = (await client.get(f"/api/v1/incidents/{seed_demo.STORY_INCIDENT_ID}")).json()
        effect = (
            await client.get("/api/v1/interventions/demo-intervention-smoke/measurement")
        ).json()["data"]
    assert incident["status"] == "RESOLVED"
    assert incident["severity"] == "VERY_HIGH"
    assert effect["pre_reading_count"] == 7
    assert effect["post_reading_count"] == 19
    assert effect["pre_intervention_pm25"] > 2 * effect["post_intervention_pm25"]


async def test_a_report_during_the_demo_opens_a_case_and_reseeding_clears_it(
    database, memory_cache, monkeypatch
):
    monkeypatch.setattr(settings, "RISK_AUTO_INCIDENT_ORGANIZATION_ID", seed_demo.DEMO_ORG_ID)
    citizen = SimpleNamespace(id="demo-citizen-user", role="CITIZEN")
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: citizen)
    latitude, longitude = seed_demo.REPORT_HERE
    body = {
        "location": {"latitude": latitude, "longitude": longitude},
        "category": "WASTE_INCINERATION",
        "description": "Smoke from burning waste near the school",
        "media_urls": [],
    }
    seen = set()
    for _ in range(2):  # A rehearsal, then the real thing.
        await seed_demo.seed()
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            report = (await client.post("/api/v1/reports/", json=body)).json()["data"]
            incident = (await client.get(f"/api/v1/incidents/{report['incident_id']}")).json()
        assert (incident["status"], incident["severity"]) == ("OPEN", "VERY_HIGH")
        seen.add(report["incident_id"])
    assert len(seen) == 2

    await seed_demo.seed()
    database.expire_all()
    assert await database.get(Incident, report["incident_id"]) is None
    assert await database.get(CitizenReport, report["id"]) is None


async def test_the_queue_shows_every_stage_and_newest_reports_first(database, memory_cache):
    await seed_demo.seed()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        incidents = (await client.get("/api/v1/incidents/")).json()["data"]
        reports = (await client.get("/api/v1/reports/")).json()["data"]
    seeded = {item["id"]: item for item in incidents if item["id"].startswith("demo-")}
    assert {item["status"] for item in seeded.values()} == {
        "OPEN", "INVESTIGATING", "DISPATCHED", "MITIGATED", "RESOLVED",
    }  # fmt: skip
    times = [item["created_at"] for item in reports]
    assert times == sorted(times, reverse=True)
    linked = {item["incident_id"] for item in reports if item["id"].startswith("demo-")} - {None}
    assert linked <= seeded.keys() and len(linked) == 4
