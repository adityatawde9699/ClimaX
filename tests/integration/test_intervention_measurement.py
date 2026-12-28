import os
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import httpx
import pytest
from main import app

from models.entities import (
    DataSource,
    EnvironmentalObservation,
    Incident,
    Intervention,
    Organization,
    Sensor,
)
from services.measurement_service import MeasurementService

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_DATABASE_TESTS") != "1",
    reason="requires PostgreSQL/PostGIS and migrated schema",
)

LATITUDE, LONGITUDE = -45.0, 95.0
METRES_PER_DEGREE = 111_130
DISPATCHED = datetime(2026, 11, 2, 6, tzinfo=UTC)


def point(metres_north=0.0):
    latitude = LATITUDE + metres_north / METRES_PER_DEGREE
    return {
        "latitude": latitude,
        "longitude": LONGITUDE,
        "geom": f"SRID=4326;POINT({LONGITUDE} {latitude})",
    }


async def add_intervention(database, readings, *, completed=True):
    """Add readings given as (metres from the incident, hours from dispatch, PM2.5, quality)."""
    organization_id, source_id = str(uuid4()), str(uuid4())
    incident_id, intervention_id = str(uuid4()), str(uuid4())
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
        ]
    )
    await database.flush()
    sensors = {metres: str(uuid4()) for metres, *_ in readings}
    database.add_all(
        Sensor(
            id=sensor_id,
            data_source_id=source_id,
            external_sensor_id=sensor_id,
            sensor_type="GOVERNMENT_STATION",
            model_name="Test",
            **point(metres),
        )
        for metres, sensor_id in sensors.items()
    )
    database.add(
        Incident(
            id=incident_id,
            organization_id=organization_id,
            title="Test",
            severity="HIGH",
            category="OTHER",
            **point(),
        )
    )
    await database.flush()
    database.add(
        Intervention(
            id=intervention_id,
            incident_id=incident_id,
            intervention_type="ROAD_WATERING",
            dispatched_at=DISPATCHED,
            completed_at=DISPATCHED + timedelta(hours=2) if completed else None,
            executing_agency="Test",
            action_summary="Test",
        )
    )
    database.add_all(
        EnvironmentalObservation(
            id=str(uuid4()),
            sensor_id=sensors[metres],
            timestamp=DISPATCHED + timedelta(hours=hours),
            pm25=pm25,
            quality_flag=quality,
        )
        for metres, hours, pm25, quality in readings
    )
    await database.flush()
    return intervention_id


@pytest.mark.asyncio
async def test_averages_only_nearby_readings_inside_each_window(database):
    intervention_id = await add_intervention(
        database,
        [
            (0, -5, 100, "VALID"),
            (1900, -1, 140, "VALID"),
            (0, 7, 50, "VALID"),
            (1900, 23, 70, "VALID"),
            # Every reading below must be ignored.
            (2100, -1, 900, "VALID"),
            (2100, 12, 900, "VALID"),
            (50_000, -2, 900, "VALID"),
            (0, -7, 900, "VALID"),
            (0, 1, 900, "VALID"),
            (0, 5, 900, "VALID"),
            (0, 25, 900, "VALID"),
            (0, -2, 900, "SUSPECT"),
            (0, -3, None, "VALID"),
        ],
    )
    result = await MeasurementService().measure(database, intervention_id)
    assert (result.pre_intervention_pm25, result.pre_reading_count) == (120, 2)
    assert (result.post_intervention_pm25, result.post_reading_count) == (60, 2)
    assert (result.delta_pm25, result.delta_pm25_percent) == (-60, -50)


@pytest.mark.asyncio
async def test_no_change_is_reported_without_readings(database):
    intervention_id = await add_intervention(database, [(5000, -1, 100, "VALID")])
    result = await MeasurementService().measure(database, intervention_id)
    assert (result.pre_reading_count, result.post_reading_count) == (0, 0)
    assert result.delta_pm25_percent is None
    assert await MeasurementService().measure(database, "missing") is None


@pytest.mark.asyncio
async def test_measurement_and_average_change_endpoints(database):
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:

        async def effectiveness():
            response = await client.get("/api/v1/analytics/intervention-effectiveness")
            assert response.status_code == 200, response.text
            return response.json()["data"]

        before = await effectiveness()
        intervention_id = await add_intervention(
            database, [(0, -1, 100, "VALID"), (0, 8, 80, "VALID")]
        )
        await add_intervention(
            database, [(0, -1, 100, "VALID"), (0, 8, 10, "VALID")], completed=False
        )
        await database.commit()

        measurement = await client.get(f"/api/v1/interventions/{intervention_id}/measurement")
        assert measurement.status_code == 200, measurement.text
        assert measurement.json()["data"]["pre_reading_count"] >= 1
        assert (await client.get("/api/v1/interventions/missing/measurement")).status_code == 404

        after = await effectiveness()
        assert after["measured"] == before["measured"] + 1
        assert after["average_pm25_change"] < 0
        assert after["average_pm25_change_percent"] < 0
