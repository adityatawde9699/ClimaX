"""Reports placed by address, and the monthly AQI calendar."""

import os
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from httpx import ASGITransport, AsyncClient
from integrations.geocoding_adapter import GeocodingAdapter, Place
from main import app
from security.jwt import get_current_user
from test_demo_seed import seed_demo

from core.config import settings
from models.entities import DataSource, EnvironmentalObservation, Sensor

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_DATABASE_TESTS") != "1", reason="requires a migrated PostgreSQL/PostGIS database"
)


@pytest.fixture
async def client(database, memory_cache, monkeypatch):
    await seed_demo.seed()
    monkeypatch.setattr(settings, "RISK_AUTO_INCIDENT_ORGANIZATION_ID", seed_demo.DEMO_ORG_ID)
    citizen = SimpleNamespace(id="demo-citizen-user", role="CITIZEN")
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: citizen)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client
    await seed_demo.seed()


def report(**values):
    return {
        "category": "FIRECRACKERS",
        "emission_level": "HIGH",
        "description": "Thick smoke in the lane",
        **values,
    }


def find(monkeypatch, result):
    lookup = AsyncMock(**{"side_effect" if isinstance(result, Exception) else "return_value": result})
    monkeypatch.setattr(GeocodingAdapter, "find", lookup)
    return lookup


async def test_the_demo_address_opens_a_case_without_coordinates(client, monkeypatch):
    lookup = find(monkeypatch, None)
    body = report(address_text=f"Near {seed_demo.REPORT_HERE_ADDRESS}", pincode="431003")
    data = (await client.post("/api/v1/reports/", json=body)).json()["data"]
    assert data["status"] == "LINKED" and data["incident_id"]
    assert (data["pincode"], data["emission_level"]) == ("431003", "HIGH")
    assert (data["location_precision"], data["matched_place"]) == (
        "ADDRESS",
        "Sant Meera School, CIDCO N-3",
    )
    # A known school needs no online lookup, so the demo does not depend on one.
    lookup.assert_not_awaited()


async def test_an_address_found_online_opens_a_case(client, monkeypatch):
    find(monkeypatch, Place(*seed_demo.REPORT_HERE, "Some shop", "ADDRESS"))
    body = report(address_text="Some shop")
    data = (await client.post("/api/v1/reports/", json=body)).json()["data"]
    assert (data["status"], data["matched_place"]) == ("LINKED", "Some shop")


async def test_a_report_placed_only_by_area_is_kept_but_opens_no_case(client, monkeypatch):
    find(monkeypatch, Place(*seed_demo.REPORT_HERE, "431003", "AREA"))
    data = (await client.post("/api/v1/reports/", json=report(pincode="431003"))).json()["data"]
    assert (data["status"], data["incident_id"]) == ("SUBMITTED", None)
    assert data["location_precision"] == "AREA"


async def test_a_device_location_is_used_without_a_lookup(client, monkeypatch):
    lookup = find(monkeypatch, None)
    body = report(location={"latitude": 19.91, "longitude": 75.35}, address_text=" ", pincode="")
    data = (await client.post("/api/v1/reports/", json=body)).json()["data"]
    assert (data["location_precision"], data["address_text"]) == ("DEVICE", None)
    lookup.assert_not_awaited()


@pytest.mark.parametrize(
    ("result", "body", "status"),
    [
        (None, {"address_text": "Nowhere"}, 422),
        (RuntimeError("offline"), {"address_text": "Somewhere"}, 503),
        (None, {}, 422),
        (None, {"pincode": "0123"}, 422),
    ],
)
async def test_a_report_that_cannot_be_placed_is_refused(client, monkeypatch, result, body, status):
    find(monkeypatch, result)
    assert (await client.post("/api/v1/reports/", json=report(**body))).status_code == status


async def test_the_calendar_averages_each_local_day_by_station(client, database):
    source_id, first, second = str(uuid4()), str(uuid4()), str(uuid4())
    database.add(DataSource(id=source_id, name="Test", source_type="TEST", provider="Test"))
    await database.flush()
    for sensor_id in (first, second):
        database.add(
            Sensor(
                id=sensor_id,
                data_source_id=source_id,
                external_sensor_id=sensor_id,
                sensor_type="GOVERNMENT_STATION",
                model_name="Test",
                latitude=0,
                longitude=0,
                geom="SRID=4326;POINT(0 0)",
            )
        )
    await database.flush()
    local = ZoneInfo("Asia/Kolkata")
    # 00:30 on 2 March in India is still 1 March in UTC.
    for sensor_id, day, hour, pm25, flag in (
        (first, 2, 0, 20, "VALID"),
        (first, 2, 12, 40, "VALID"),
        (first, 2, 13, 400, "SUSPECT"),
        (second, 2, 12, 90, "VALID"),
        (first, 31, 23, 60, "VALID"),
    ):
        database.add(
            EnvironmentalObservation(
                id=str(uuid4()),
                sensor_id=sensor_id,
                timestamp=datetime(2001, 3, day, hour, 30, tzinfo=local),
                pm25=pm25,
                quality_flag=flag,
            )
        )
    await database.commit()
    url = "/api/v1/analytics/aqi-calendar?year=2001&month=3"
    days = (await client.get(url)).json()["data"]
    # Averages of 30 and 90 are AQI 50 and 200.
    assert [(day["date"], day["aqi"], day["stations"], day["readings"]) for day in days] == [
        ("2001-03-02", 125, 2, 3),
        ("2001-03-31", 100, 1, 1),
    ]
    only = (await client.get(f"{url}&sensor_id={second}")).json()["data"]
    assert [day["aqi"] for day in only] == [200]
    assert (await client.get(url.replace("month=3", "month=13"))).status_code == 422


async def test_the_demo_calendar_has_no_gaps(client, database):
    now = datetime.now(ZoneInfo("Asia/Kolkata"))
    url = f"/api/v1/analytics/aqi-calendar?year={now.year}&month={now.month}"
    days = (await client.get(url)).json()["data"]
    # Just after midnight the newest whole-hour sample can still belong to yesterday.
    assert now.day - 1 <= len(days) <= now.day
    assert all(day["stations"] >= 1 for day in days)
