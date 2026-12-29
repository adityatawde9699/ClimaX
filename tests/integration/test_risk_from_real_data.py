import asyncio
import os
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest
from integrations.air_quality_adapter import (
    AirQualityAdapter,
    AirQualityForecast,
    HourlyAirQuality,
)
from main import app
from security.jwt import get_current_user
from sqlalchemy import func, select

from core.config import settings
from models.entities import (
    DataSource,
    EnvironmentalObservation,
    Incident,
    Organization,
    SensitiveSite,
    Sensor,
    User,
)

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_DATABASE_TESTS") != "1",
    reason="requires PostgreSQL/PostGIS and migrated schema",
)


def point(latitude, longitude):
    return {
        "latitude": latitude,
        "longitude": longitude,
        "geom": f"SRID=4326;POINT({longitude} {latitude})",
    }


@pytest.fixture
async def place(database, memory_cache, monkeypatch):
    """A fresh mid-ocean location with an organisation that receives automatic incidents."""
    seed = uuid4().int
    latitude, longitude = -40 + seed % 3000 / 100, 60 + seed // 3000 % 3000 / 100
    organization_id, source_id, user_id = str(uuid4()), str(uuid4()), str(uuid4())
    database.add_all(
        [
            Organization(
                id=organization_id,
                name="Test corporation",
                jurisdiction_code=f"TEST-{organization_id}",
                department="Environment",
                contact_email="test@example.com",
            ),
            DataSource(id=source_id, name="Test", source_type="TEST", provider="Test"),
            User(id=user_id, email=f"{user_id}@example.com", full_name="Citizen"),
        ]
    )
    await database.commit()
    monkeypatch.setattr(settings, "RISK_AUTO_INCIDENT_ORGANIZATION_ID", organization_id)
    monkeypatch.setitem(
        app.dependency_overrides, get_current_user, lambda: SimpleNamespace(id=user_id, role="CITIZEN")
    )

    async def add_reading(aqi, *, age=timedelta(minutes=10), offset=0.0, quality="VALID"):
        sensor_id = str(uuid4())
        database.add(
            Sensor(
                id=sensor_id,
                data_source_id=source_id,
                external_sensor_id=sensor_id,
                sensor_type="GOVERNMENT_STATION",
                model_name="Test",
                **point(latitude + offset, longitude),
            )
        )
        await database.flush()
        database.add(
            EnvironmentalObservation(
                id=str(uuid4()),
                sensor_id=sensor_id,
                timestamp=datetime.now(UTC) - age,
                aqi=aqi,
                quality_flag=quality,
            )
        )
        await database.commit()

    async def add_schools(count):
        database.add_all(
            SensitiveSite(
                id=str(uuid4()), name="School", type="SCHOOL", **point(latitude, longitude)
            )
            for _ in range(count)
        )
        await database.commit()

    async def evaluate():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get(f"/api/v1/risk?lat={latitude}&lng={longitude}")

    async def incidents():
        return await database.scalar(
            select(func.count())
            .select_from(Incident)
            .where(Incident.organization_id == organization_id)
        )

    async def report():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.post(
                "/api/v1/reports/",
                json={
                    "location": {"latitude": latitude, "longitude": longitude},
                    "category": "WASTE_INCINERATION",
                    "description": "Smoke from burning waste near the school",
                    "media_urls": [],
                },
            )

    class Place:
        pass

    result = Place()
    result.add_reading, result.add_schools = add_reading, add_schools
    result.report = report
    result.evaluate, result.incidents, result.cache = evaluate, incidents, memory_cache
    return result


def use_forecast(monkeypatch, pm25):
    start = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
    hours = [HourlyAirQuality(start + timedelta(hours=i), pm25, None) for i in range(-24, 74)]
    forecast = AsyncMock(return_value=AirQualityForecast("test", hours))
    monkeypatch.setattr(AirQualityAdapter, "get_forecast", forecast)
    return forecast


@pytest.mark.asyncio
async def test_very_poor_air_near_three_schools_opens_exactly_one_incident(place, monkeypatch):
    forecast = use_forecast(monkeypatch, 10)
    await place.add_reading(350)
    await place.add_schools(3)
    response = await place.evaluate()
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["severity"] in {"VERY_HIGH", "CRITICAL"}
    assert data["sensitive_receptors_count"] == 3
    forecast.assert_not_awaited()
    assert await place.incidents() == 1

    # Served from cache, and then evaluated again: neither opens a second incident.
    assert (await place.evaluate()).json()["data"]["id"] == data["id"]
    place.cache.clear()
    assert (await place.evaluate()).json()["data"]["id"] != data["id"]
    assert await place.incidents() == 1


@pytest.mark.asyncio
async def test_clean_air_opens_no_incident_even_near_many_schools(place, monkeypatch):
    use_forecast(monkeypatch, 250)
    await place.add_reading(40)
    await place.add_schools(8)
    assert (await place.evaluate()).json()["data"]["severity"] == "HIGH"
    assert await place.incidents() == 0


@pytest.mark.asyncio
async def test_forecast_is_used_when_no_station_reading_is_usable(place, monkeypatch):
    use_forecast(monkeypatch, 185)  # AQI 350
    await place.add_reading(20, age=timedelta(hours=5))
    await place.add_reading(20, offset=0.1)
    await place.add_reading(20, quality="SUSPECT")
    await place.add_schools(3)
    assert (await place.evaluate()).json()["data"]["severity"] == "VERY_HIGH"
    assert await place.incidents() == 1


@pytest.mark.asyncio
async def test_no_air_quality_data_is_an_error_not_a_guess(place, monkeypatch):
    monkeypatch.setattr(
        AirQualityAdapter, "get_forecast", AsyncMock(side_effect=RuntimeError("offline"))
    )
    assert (await place.evaluate()).status_code == 503
    assert place.cache == {}


@pytest.mark.asyncio
async def test_reports_where_risk_is_very_high_share_one_new_incident(place, monkeypatch):
    use_forecast(monkeypatch, 10)
    await place.add_reading(350)
    await place.add_schools(3)
    first, second = (await place.report()).json()["data"], (await place.report()).json()["data"]
    assert first["status"] == "LINKED"
    assert first["incident_id"] and first["incident_id"] == second["incident_id"]
    assert await place.incidents() == 1


@pytest.mark.asyncio
async def test_reports_sent_at_the_same_moment_open_one_incident(place, monkeypatch):
    use_forecast(monkeypatch, 10)
    await place.add_reading(350)
    await place.add_schools(3)
    responses = await asyncio.gather(*(place.report() for _ in range(5)))
    assert len({response.json()["data"]["incident_id"] for response in responses}) == 1
    assert await place.incidents() == 1


@pytest.mark.asyncio
async def test_a_report_in_clean_air_opens_no_incident(place, monkeypatch):
    use_forecast(monkeypatch, 10)
    await place.add_reading(40)
    await place.add_schools(8)
    data = (await place.report()).json()["data"]
    assert (data["status"], data["incident_id"]) == ("SUBMITTED", None)
    assert await place.incidents() == 0


@pytest.mark.asyncio
async def test_a_report_is_kept_when_the_risk_check_fails(place, monkeypatch):
    monkeypatch.setattr(
        AirQualityAdapter, "get_forecast", AsyncMock(side_effect=RuntimeError("offline"))
    )
    response = await place.report()
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert (data["status"], data["incident_id"]) == ("SUBMITTED", None)
    assert await place.incidents() == 0
