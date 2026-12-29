"""Seed a repeatable ClimaX demo for Chhatrapati Sambhajinagar into the configured database.

Every reading, report, forecast and incident here is sample data. Schools and hospitals are real
places, with names and coordinates from OpenStreetMap (© OpenStreetMap contributors, ODbL).

Running it again restores the demo to its starting point: rows are written by fixed ID, and
anything added to the seeded incidents during a demo is removed.
"""

import asyncio
from datetime import UTC, datetime, timedelta
from zlib import crc32

from integrations.cache import cache
from repositories.sensitive_sites import SensitiveSiteRepository
from security.jwt import hash_password
from sqlalchemy import delete, insert, select, update

from core.config import settings
from core.database import AsyncSessionLocal
from models.entities import (
    AIAnalysis,
    Alert,
    CitizenReport,
    DataSource,
    EnvironmentalObservation,
    Incident,
    Intervention,
    InterventionMeasurement,
    Organization,
    Prediction,
    RiskAssessment,
    SensitiveSite,
    Sensor,
    User,
    Verification,
)
from services.aqi import india_aqi
from services.risk_service import score_risk, sensitivity_index

# RISK_AUTO_INCIDENT_ORGANIZATION_ID must hold this ID for automatic incidents to open.
DEMO_ORG_ID = "demo-org-sambhajinagar"
DEMO_SOURCE_ID = "demo-source-sample-stations"
STORY_INCIDENT_ID = "demo-incident-smoke"
OPEN_INCIDENT_ID = "demo-incident-dust"

ACCOUNTS = (
    ("demo-citizen-user", "demo@climax.local", "ClimaX Demo Citizen", "CITIZEN", "ClimaXDemo2026!"),
    (
        "demo-authority-user",
        "authority@climax.local",
        "ClimaX Demo Authority",
        "AUTHORITY",
        "ClimaXAuthority2026!",
    ),
    (
        "demo-researcher-user",
        "researcher@climax.local",
        "ClimaX Demo Researcher",
        "RESEARCHER",
        "ClimaXResearcher2026!",
    ),
)

# ID suffix, name, type, latitude, longitude, locality
SITES = (
    ("school-01", "Terana High School", "SCHOOL", 19.88577, 75.35801, "CIDCO N-6"),
    ("school-02", "Sonamata School", "SCHOOL", 19.88520, 75.36364, "CIDCO N-6"),
    ("school-03", "Baliram Patil School", "SCHOOL", 19.89660, 75.35768, "HUDCO N-9"),
    ("school-04", "SBOA High School", "SCHOOL", 19.91011, 75.35259, "Harsul"),
    ("school-05", "St. Lawrence High School", "SCHOOL", 19.87586, 75.36534, "CIDCO N-1"),
    ("school-06", "Sant Meera School", "SCHOOL", 19.87130, 75.36200, "CIDCO N-3"),
    ("school-07", "St. Francis De Sales High School", "SCHOOL", 19.87382, 75.34909, "Jalna Road"),
    ("school-08", "Maratha High School", "SCHOOL", 19.88636, 75.33202, "Shahganj"),
    ("school-09", "Podar International School", "SCHOOL", 19.85760, 75.33944, "Garkheda"),
    ("school-10", "Sudhakar Naik School", "SCHOOL", 19.86296, 75.36246, "Garkheda"),
    (
        "hospital-01",
        "Municipal Hospital for Women and Children",
        "HOSPITAL",
        19.89188,
        75.35944,
        "CIDCO N-8",
    ),
    ("hospital-02", "Sakolkar Charitable Hospital", "HOSPITAL", 19.88292, 75.36554, "CIDCO N-6"),
    ("hospital-03", "MGM Medical College and Hospital", "HOSPITAL", 19.87781, 75.35431, "CIDCO N-6"),
    (
        "hospital-04",
        "Government Medical College and Hospital",
        "HOSPITAL",
        19.89079,
        75.31932,
        "Panchakki",
    ),
    (
        "hospital-05",
        "Government Hospital, Bansilal Nagar",
        "HOSPITAL",
        19.86597,
        75.31452,
        "Bansilal Nagar",
    ),
    ("school-11", "Shriram High School", "SCHOOL", 19.87070, 75.38376, "Chikalthana"),
    ("school-12", "Ujjwalatai Pawar School", "SCHOOL", 19.87063, 75.38449, "Chikalthana"),
    ("school-13", "Sushiladevi School", "SCHOOL", 19.86971, 75.38454, "Chikalthana"),
    ("school-14", "Shishu Vihar High School", "SCHOOL", 19.88445, 75.32665, "Aurangpura"),
    ("school-15", "Sharada Mandir", "SCHOOL", 19.88240, 75.32788, "Aurangpura"),
    ("school-16", "Saraswati Bhuvan", "SCHOOL", 19.88166, 75.32736, "Aurangpura"),
    ("school-17", "Dnyaneshwar School", "SCHOOL", 19.89667, 75.32026, "Begumpura"),
    ("school-18", "Vidnyan Vardhini High School", "SCHOOL", 19.87666, 75.33607, "Rokadiya Hanuman Colony"),
    ("school-19", "Swami Vivekanand School", "SCHOOL", 19.88900, 75.30494, "Padegaon Road"),
    ("school-20", "Ravindranath Tagore School", "SCHOOL", 19.87931, 75.32253, "Samarth Nagar"),
    ("hospital-11", "Matoshri Hospital", "HOSPITAL", 19.86610, 75.36713, "CIDCO N-3"),
    ("hospital-12", "Synergy Hospital", "HOSPITAL", 19.86809, 75.36736, "CIDCO N-3"),
    ("hospital-06", "Seth Nandlal Dhoot Hospital", "HOSPITAL", 19.87234, 75.38750, "Chikalthana"),
    ("hospital-07", "District Civil Hospital, Chikalthana", "HOSPITAL", 19.88161, 75.38229, "Chikalthana"),
    ("hospital-08", "Kamalnayan Bajaj Hospital", "HOSPITAL", 19.85138, 75.31493, "Beed Bypass"),
    ("hospital-09", "Cancer Hospital", "HOSPITAL", 19.89189, 75.32897, "Aam Khas"),
    ("hospital-10", "AMC Hospital", "HOSPITAL", 19.91242, 75.35235, "Harsul"),
)

# Hourly PM2.5 and PM10 in µg/m³, oldest first. The last value is the current hour.
SMOKE_PM25 = (
    52, 55, 58, 62, 66, 74, 88, 104, 122, 136, 142, 138, 131, 118, 104, 92, 83, 76, 70, 64, 60, 56,
    54, 52, 50, 49, 51, 54, 57, 55, 52, 49, 47, 46, 48, 50, 49, 47, 46, 44, 43, 44, 45,
)  # fmt: skip
SMOKE_PM10 = tuple(round(value * 1.4) for value in SMOKE_PM25)
DUST_PM25 = (48, 47, 46, 47, 49, 52, 55, 58, 60, 62, 63, 64)
DUST_PM10 = (105, 108, 112, 118, 126, 137, 149, 162, 174, 183, 188, 192)
# High now, with no incident yet: a report sent from REPORT_HERE during a demo opens one.
JALNA_ROAD_PM25 = (58, 61, 65, 70, 77, 85, 94, 102, 108, 112, 114, 115)
JALNA_ROAD_PM10 = tuple(round(value * 1.5) for value in JALNA_ROAD_PM25)
CHIKALTHANA_PM25 = (62, 64, 67, 71, 75, 79, 82, 85, 87, 88, 89, 88)
CHIKALTHANA_PM10 = tuple(round(value * 1.6) for value in CHIKALTHANA_PM25)
AURANGPURA_PM25 = (41, 40, 43, 49, 58, 67, 73, 76, 74, 71, 70, 72)
AURANGPURA_PM10 = tuple(round(value * 1.7) for value in AURANGPURA_PM25)
BEED_BYPASS_PM25 = (55, 58, 61, 63, 64, 62, 58, 54, 50, 47, 45, 44)
BEED_BYPASS_PM10 = (150, 162, 171, 178, 180, 172, 155, 138, 122, 110, 103, 99)
HARSUL_PM25 = (31, 30, 30, 32, 34, 35, 36, 35, 34, 33, 33, 34)
HARSUL_PM10 = tuple(round(value * 1.8) for value in HARSUL_PM25)

# ID, station code, latitude, longitude, PM2.5, PM10
STATIONS = (
    ("demo-sensor-cidco", "SAMPLE-CIDCO-N6", 19.8840, 75.3600, SMOKE_PM25, SMOKE_PM10),
    ("demo-sensor-station-road", "SAMPLE-STATION-ROAD", 19.8625, 75.3120, DUST_PM25, DUST_PM10),
    # More than 2 km from the smoke incident, so it stays out of that before-and-after result.
    (
        "demo-sensor-jalna-road",
        "SAMPLE-JALNA-ROAD",
        19.8655,
        75.3560,
        JALNA_ROAD_PM25,
        JALNA_ROAD_PM10,
    ),
    (
        "demo-sensor-chikalthana",
        "SAMPLE-CHIKALTHANA",
        19.8760,
        75.3860,
        CHIKALTHANA_PM25,
        CHIKALTHANA_PM10,
    ),
    (
        "demo-sensor-aurangpura",
        "SAMPLE-AURANGPURA",
        19.8835,
        75.3280,
        AURANGPURA_PM25,
        AURANGPURA_PM10,
    ),
    (
        "demo-sensor-beed-bypass",
        "SAMPLE-BEED-BYPASS",
        19.8490,
        75.3230,
        BEED_BYPASS_PM25,
        BEED_BYPASS_PM10,
    ),
    ("demo-sensor-harsul", "SAMPLE-HARSUL", 19.9105, 75.3480, HARSUL_PM25, HARSUL_PM10),
)

SMOKE_LOCATION = (19.8848, 75.3615)
DUST_LOCATION = (19.8640, 75.3130)
REPORT_HERE = (19.8735, 75.3570)
REPORT_HERE_ADDRESS = "Sant Meera School, N-3 CIDCO"

STATION_NAMES = {
    "demo-sensor-cidco": "CIDCO N-6",
    "demo-sensor-station-road": "Station Road",
    "demo-sensor-jalna-road": "Jalna Road",
    "demo-sensor-chikalthana": "Chikalthana",
    "demo-sensor-aurangpura": "Aurangpura",
    "demo-sensor-beed-bypass": "Beed Bypass",
    "demo-sensor-harsul": "Harsul",
}
# Earlier days for the AQI calendar: four readings a day around a usual PM2.5 for each station.
HISTORY_DAYS = 60
HISTORY_HOURS = (0, 6, 12, 18)
USUAL_PM25 = {
    "demo-sensor-cidco": 58,
    "demo-sensor-station-road": 70,
    "demo-sensor-jalna-road": 84,
    "demo-sensor-chikalthana": 88,
    "demo-sensor-aurangpura": 68,
    "demo-sensor-beed-bypass": 74,
    "demo-sensor-harsul": 40,
}

# Cases already under way, so the queue shows every stage. None uses the category OTHER, which
# marks incidents opened by the risk check. Times are in hours before the current hour.
QUEUE = (
    {
        "name": "chikalthana",
        "title": "Factory smoke in the Chikalthana industrial area",
        "status": "INVESTIGATING",
        "category": "INDUSTRIAL_EMISSION",
        "location": (19.8748, 75.3848),
        "sensor": "demo-sensor-chikalthana",
        "opened": 6,
        "updated": 4,
        "report": "Dark smoke from a factory chimney since early morning. Strong chemical smell.",
        "address": "Chikalthana industrial area",
        "pincode": "431006",
        "level": "HIGH",
    },
    {
        "name": "aurangpura",
        "title": "Traffic fumes in the Aurangpura market",
        "status": "DISPATCHED",
        "category": "VEHICULAR_CONGESTION",
        "location": (19.8830, 75.3285),
        "sensor": "demo-sensor-aurangpura",
        "opened": 5,
        "updated": 2,
        "report": "Vehicles stuck with engines running outside the school gate every morning.",
        "address": "Aurangpura market",
        "pincode": "431001",
        "level": "MODERATE",
        "crew": ("TRAFFIC_DIVERSION", "Traffic police", "Diverting heavy vehicles.", None, None),
    },
    {
        "name": "beed-bypass",
        "title": "Road dust on Beed Bypass",
        "status": "MITIGATED",
        "category": "ROAD_DUST",
        "location": (19.8500, 75.3215),
        "sensor": "demo-sensor-beed-bypass",
        "opened": 9,
        "updated": 3,
        "report": "Trucks raise thick dust on the broken shoulder. Shops keep their shutters down.",
        "address": "Beed Bypass",
        "pincode": "431005",
        "level": "MODERATE",
        "crew": ("ROAD_WATERING", "Municipal field team", "Watered and swept the road.", 6, 4),
    },
)
CREW_SENT = {"aurangpura": 2, "beed-bypass": 7}

# Reports still waiting for an officer: name, hours ago, status, category, location, place, text.
WAITING_REPORTS = (
    (
        "harsul",
        3,
        "SUBMITTED",
        "WASTE_INCINERATION",
        (19.9098, 75.3512),
        "Harsul",
        "431008",
        "MODERATE",
        "Garbage being burnt behind the vegetable market. It happens most evenings.",
    ),
    (
        "garkheda",
        8,
        "TRIAGED",
        "CONSTRUCTION_DUST",
        (19.8590, 75.3400),
        "Garkheda",
        "431009",
        "LOW",
        "Uncovered sand and cement at a building site. Dust blows into nearby houses.",
    ),
)

# The smoke story, in hours before the current hour. The measurement compares the 6 hours before
# dispatch with hours 6 to 24 after it, so the after window has closed by the time of resolution.
FORECAST_ISSUED = 38
REPORTED = 34
INCIDENT_OPENED = 33
DISPATCHED = 30
EXECUTED = 29
COMPLETED = 27
RESOLVED = 5


def point(latitude: float, longitude: float) -> str:
    return f"SRID=4326;POINT({longitude} {latitude})"


class Seeder:
    """Writes rows by ID and remembers them, so stale demo rows can be removed afterwards."""

    def __init__(self, session, now: datetime):
        self.session = session
        self.now = now
        self.written: dict[type, set[str]] = {}

    def ago(self, hours: float) -> datetime:
        return self.now - timedelta(hours=hours)

    async def put(self, model, item_id: str, at: datetime | None = None, **values):
        values = {"created_at": at or self.now, "updated_at": at or self.now, **values}
        if "geom" in model.__table__.columns:
            values["geom"] = point(values["latitude"], values["longitude"])
        item = await self.session.get(model, item_id)
        if item is None:
            item = model(id=item_id, **values)
            self.session.add(item)
        else:
            # Written out in full: an UPDATE without updated_at would set it to the current time.
            await self.session.execute(update(model).where(model.id == item_id).values(**values))
        self.written.setdefault(model, set()).add(item_id)

    async def accounts(self) -> dict[str, str]:
        ids = {}
        for user_id, email, name, role, password in ACCOUNTS:
            organization_id = DEMO_ORG_ID if role == "AUTHORITY" else None
            user = await self.session.scalar(select(User).where(User.email == email))
            if user is None:
                user = User(
                    id=user_id,
                    email=email,
                    full_name=name,
                    password_hash=hash_password(password),
                    role=role,
                    organization_id=organization_id,
                    preferred_language="en",
                    is_active=True,
                )
                self.session.add(user)
            elif user.role != role:
                raise RuntimeError(f"Existing demo email {email} has the wrong role")
            else:
                user.organization_id = organization_id
            ids[role] = user.id
        await self.session.flush()
        return ids

    async def remove_automatic_incidents(self) -> None:
        """Drop incidents the risk check opened during a demo, so the next demo can open its own.

        Reports sent by the demo accounts go with them. Anyone else's report is kept, unlinked.
        """
        session = self.session
        automatic = select(Incident.id).where(
            Incident.organization_id == DEMO_ORG_ID,
            Incident.id.not_like("demo-%"),
            Incident.category == "OTHER",
            Incident.title.like("Automatic % risk incident"),
        )
        demo_users = select(User.id).where(User.email.in_([account[1] for account in ACCOUNTS]))
        linked = CitizenReport.incident_id.in_(automatic)
        demo_reports = select(CitizenReport.id).where(linked, CitizenReport.user_id.in_(demo_users))
        interventions = select(Intervention.id).where(Intervention.incident_id.in_(automatic))
        for statement in (
            delete(InterventionMeasurement).where(
                InterventionMeasurement.intervention_id.in_(interventions)
            ),
            delete(Verification).where(Verification.incident_id.in_(automatic)),
            delete(Intervention).where(Intervention.incident_id.in_(automatic)),
            delete(AIAnalysis).where(AIAnalysis.report_id.in_(demo_reports)),
            delete(CitizenReport).where(linked, CitizenReport.user_id.in_(demo_users)),
            update(CitizenReport).where(linked).values(incident_id=None, status="SUBMITTED"),
            delete(Incident).where(Incident.id.in_(automatic)),
        ):
            await session.execute(statement.execution_options(synchronize_session=False))

    async def remove_stale(self) -> None:
        """Drop earlier demo rows that are no longer seeded, and changes made during a demo."""
        session = self.session

        def stale(model):
            return model.id.like("demo-%") & model.id.not_in(self.written.get(model, set()))

        async def remove(model, condition):
            await session.execute(
                delete(model).where(condition).execution_options(synchronize_session=False)
            )

        demo_incidents = select(Incident.id).where(Incident.id.like("demo-%"))
        added = Intervention.incident_id.in_(demo_incidents) & Intervention.id.not_in(
            self.written[Intervention]
        )
        demo_interventions = select(Intervention.id).where(
            Intervention.incident_id.in_(demo_incidents)
        )
        await remove(
            InterventionMeasurement, InterventionMeasurement.intervention_id.in_(demo_interventions)
        )
        await remove(Verification, Verification.incident_id.in_(demo_incidents))
        await remove(Intervention, added)
        await session.execute(
            update(CitizenReport)
            .where(CitizenReport.incident_id.in_(select(Incident.id).where(stale(Incident))))
            .values(incident_id=None)
        )
        await remove(Incident, stale(Incident))
        await remove(AIAnalysis, stale(AIAnalysis))
        await remove(CitizenReport, stale(CitizenReport))
        stale_sensors = select(Sensor.id).where(stale(Sensor))
        await remove(Prediction, stale(Prediction) | Prediction.sensor_id.in_(stale_sensors))
        await remove(
            EnvironmentalObservation,
            stale(EnvironmentalObservation)
            | EnvironmentalObservation.sensor_id.in_(stale_sensors),
        )
        for model in (Sensor, DataSource, RiskAssessment, Alert, SensitiveSite):
            await remove(model, stale(model))
        # Rows a person created under an earlier demo organisation move to the current one.
        stale_organizations = select(Organization.id).where(stale(Organization))
        for model in (User, Incident):
            await session.execute(
                update(model)
                .where(model.organization_id.in_(stale_organizations))
                .values(organization_id=DEMO_ORG_ID)
                .execution_options(synchronize_session=False)
            )
        await remove(Organization, stale(Organization))


def spread(text: str, low: float, high: float) -> float:
    """A number between low and high that is always the same for the same text."""
    return low + (high - low) * (crc32(text.encode()) % 1000) / 999


def reading(sensor_id: str, item_id: str, taken_at: datetime, fine: float, coarse: float) -> dict:
    return {
        "id": item_id,
        "sensor_id": sensor_id,
        "timestamp": taken_at,
        "tier": "OBSERVED",
        "quality_flag": "VALID",
        "pm25": float(fine),
        "pm10": float(coarse),
        "aqi": float(india_aqi(fine, coarse)[0]),
        "created_at": taken_at,
        "updated_at": taken_at,
    }


def earlier_readings(sensor_id: str, before: datetime) -> list[dict]:
    """Sample readings that depend only on the date, so every run writes the same days."""
    rows = []
    midnight = before.replace(hour=0)
    for days in range(HISTORY_DAYS + 1):
        day = midnight - timedelta(days=days)
        # Weather moves the whole city together. Each station adds a little of its own.
        city = spread(f"{day:%G-%V}", 0.7, 1.25) * spread(f"{day:%F}", 0.75, 1.3)
        for hour in HISTORY_HOURS:
            taken_at = day.replace(hour=hour)
            if taken_at >= before:
                continue
            fine = round(
                USUAL_PM25[sensor_id] * city * spread(f"{sensor_id}{taken_at:%F%H}", 0.85, 1.15)
            )
            rows.append(
                reading(
                    sensor_id,
                    f"{sensor_id.replace('sensor', 'h')}-{taken_at:%y%m%d%H}",
                    taken_at,
                    fine,
                    round(fine * 1.6),
                )
            )
    return rows


async def seed_stations(seeder: Seeder) -> None:
    await seeder.put(
        DataSource,
        DEMO_SOURCE_ID,
        name="Sample stations",
        source_type="SENSOR_NETWORK",
        provider="ClimaX sample data",
        refresh_interval_seconds=3600,
        is_active=True,
        meta_info={"demo": True, "coverage": "Chhatrapati Sambhajinagar"},
    )
    await seeder.session.flush()
    readings = []
    for sensor_id, code, latitude, longitude, pm25, pm10 in STATIONS:
        await seeder.put(
            Sensor,
            sensor_id,
            data_source_id=DEMO_SOURCE_ID,
            external_sensor_id=code,
            sensor_type="GOVERNMENT_STATION",
            model_name="Sample station",
            location_name=STATION_NAMES[sensor_id],
            latitude=latitude,
            longitude=longitude,
            is_calibrated=True,
            is_active=True,
            last_ping_at=seeder.now,
        )
        for hours, (fine, coarse) in enumerate(zip(reversed(pm25), reversed(pm10), strict=True)):
            item_id = f"{sensor_id}-{hours:02d}"
            readings.append(reading(sensor_id, item_id, seeder.ago(hours), fine, coarse))
        readings += earlier_readings(sensor_id, seeder.ago(len(pm25) - 1))
    # Many readings per statement: a hosted database is too far away for one at a time.
    await seeder.session.flush()
    await seeder.session.execute(
        delete(EnvironmentalObservation)
        .where(EnvironmentalObservation.id.like("demo-%"))
        .execution_options(synchronize_session=False)
    )
    for start in range(0, len(readings), 300):
        await seeder.session.execute(
            insert(EnvironmentalObservation).values(readings[start : start + 300])
        )
    seeder.written[EnvironmentalObservation] = {item["id"] for item in readings}


async def seed_smoke_story(seeder: Seeder, account_ids: dict[str, str]) -> None:
    """A citizen's report of smoke near a school, through to resolution."""
    latitude, longitude = SMOKE_LOCATION
    issued_at = seeder.ago(FORECAST_ISSUED)
    for horizon, pm25 in ((6, 139.0), (24, 118.0), (72, 84.0)):
        await seeder.put(
            Prediction,
            f"demo-prediction-smoke-{horizon}",
            at=issued_at,
            sensor_id="demo-sensor-cidco",
            latitude=STATIONS[0][2],
            longitude=STATIONS[0][3],
            forecast_timestamp=issued_at + timedelta(hours=horizon),
            horizon_hours=horizon,
            tier="PREDICTED",
            predicted_pm25=pm25,
            predicted_aqi=float(india_aqi(pm25)[0]),
            confidence_interval_low=None,
            confidence_interval_high=None,
            explanation={"summary": "Sample forecast", "dominant_pollutant": "PM2.5", "demo": True},
        )
    await seeder.put(
        Alert,
        "demo-alert-forecast",
        at=issued_at,
        title="PM2.5 forecast to rise near CIDCO N-6",
        message=(
            "PM2.5 was forecast to reach 139 µg/m³ within 6 hours. "
            "Schools nearby were advised to keep children indoors."
        ),
        severity="HIGH",
        channel="IN_APP",
        affected_radius_m=2000.0,
        is_dispatched=True,
        dispatched_at=issued_at,
        expires_at=seeder.now + timedelta(days=1),
    )

    reported_at = seeder.ago(REPORTED)
    await seeder.put(
        CitizenReport,
        "demo-report-smoke",
        at=reported_at,
        user_id=account_ids["CITIZEN"],
        tier="OBSERVED",
        latitude=latitude,
        longitude=longitude,
        address_text="Open ground, CIDCO N-6",
        pincode="431003",
        location_precision="ADDRESS",
        emission_level="HIGH",
        category="WASTE_INCINERATION",
        description="Thick smoke from burning waste on open ground near a school. Children are coughing.",
        media_urls=["sample://citizen-reports/smoke-near-school.jpg"],
        status="VERIFIED",
        incident_id=STORY_INCIDENT_ID,
    )
    await seeder.session.flush()
    await seeder.put(
        AIAnalysis,
        "demo-analysis-smoke",
        at=reported_at,
        report_id="demo-report-smoke",
        observation_id=None,
        tier="INFERRED",
        classification="WASTE_INCINERATION",
        explanation={
            "result": "The photo shows smoke consistent with burning waste.",
            "confidence": 0.87,
            "confidence_tier": "HIGH",
            "evidence": ["citizen photo", "rising PM2.5 at the nearest station"],
            "data_sources": ["demo-report-smoke", "demo-sensor-cidco"],
            "model": "Sample analysis",
            "pollution_category": "WASTE_INCINERATION",
            "suggested_severity": "VERY_HIGH",
        },
        suggested_severity="VERY_HIGH",
        confidence_score=0.87,
        raw_model_response="Sample analysis. No model was called.",
    )
    await seeder.session.flush()

    # Scored and titled the way RiskService does it when it opens an incident on its own.
    receptors = await SensitiveSiteRepository(seeder.session).count_within_radius(*SMOKE_LOCATION)
    aqi = india_aqi(SMOKE_PM25[-1 - INCIDENT_OPENED], SMOKE_PM10[-1 - INCIDENT_OPENED])[0]
    score, severity = score_risk(aqi, receptors)
    if severity not in {"VERY_HIGH", "CRITICAL"}:
        raise RuntimeError("The sample readings no longer open an automatic incident")
    await seeder.put(
        Incident,
        STORY_INCIDENT_ID,
        at=seeder.ago(INCIDENT_OPENED),
        updated_at=seeder.ago(RESOLVED),
        organization_id=DEMO_ORG_ID,
        title=f"Automatic {severity.lower().replace('_', ' ')} risk incident",
        status="RESOLVED",
        severity=severity,
        category="OTHER",
        latitude=latitude,
        longitude=longitude,
        assigned_officer_id=account_ids["AUTHORITY"],
        risk_score=score,
        ai_analysis_id="demo-analysis-smoke",
        resolved_at=seeder.ago(RESOLVED),
        root_cause_summary="Waste burning on open ground.",
    )
    await seeder.session.flush()
    await seeder.put(
        Intervention,
        "demo-intervention-smoke",
        at=seeder.ago(DISPATCHED),
        updated_at=seeder.ago(COMPLETED),
        incident_id=STORY_INCIDENT_ID,
        intervention_type="EMISSIONS_CONTROL",
        dispatched_at=seeder.ago(DISPATCHED),
        executed_at=seeder.ago(EXECUTED),
        completed_at=seeder.ago(COMPLETED),
        executing_agency="Municipal field team",
        action_summary="Put out the burning waste, cleared the ground and warned the people responsible.",
    )


async def seed_open_incident(seeder: Seeder, account_ids: dict[str, str]) -> None:
    """An incident still waiting for a crew, so the steps can be clicked through live."""
    latitude, longitude = DUST_LOCATION
    receptors = await SensitiveSiteRepository(seeder.session).count_within_radius(*DUST_LOCATION)
    score, severity = score_risk(india_aqi(DUST_PM25[-1], DUST_PM10[-1])[0], receptors)
    await seeder.put(
        Incident,
        OPEN_INCIDENT_ID,
        at=seeder.ago(2),
        organization_id=DEMO_ORG_ID,
        title="Construction dust near Station Road",
        status="OPEN",
        severity=severity,
        category="CONSTRUCTION_DUST",
        latitude=latitude,
        longitude=longitude,
        assigned_officer_id=account_ids["AUTHORITY"],
        risk_score=score,
        ai_analysis_id=None,
        resolved_at=None,
        root_cause_summary=None,
    )


async def seed_queue(seeder: Seeder, account_ids: dict[str, str]) -> None:
    """Cases at the stages between open and resolved, each started by a citizen's report."""
    readings = {station[0]: (station[4], station[5]) for station in STATIONS}
    sites = SensitiveSiteRepository(seeder.session)
    for case in QUEUE:
        latitude, longitude = case["location"]
        incident_id = f"demo-incident-{case['name']}"
        fine, coarse = (values[-1 - case["opened"]] for values in readings[case["sensor"]])
        receptors = await sites.count_within_radius(latitude, longitude)
        score, severity = score_risk(india_aqi(fine, coarse)[0], receptors)
        await seeder.put(
            Incident,
            incident_id,
            at=seeder.ago(case["opened"]),
            updated_at=seeder.ago(case["updated"]),
            organization_id=DEMO_ORG_ID,
            title=case["title"],
            status=case["status"],
            severity=severity,
            category=case["category"],
            latitude=latitude,
            longitude=longitude,
            assigned_officer_id=account_ids["AUTHORITY"],
            risk_score=score,
            ai_analysis_id=None,
            resolved_at=None,
            root_cause_summary=None,
        )
        await seeder.session.flush()
        await put_report(
            seeder,
            account_ids,
            case["name"],
            case["opened"] + 1,
            "LINKED",
            case["category"],
            case["location"],
            case["address"],
            case["pincode"],
            case["level"],
            case["report"],
            incident_id,
        )
        if "crew" in case:
            kind, agency, summary, executed, completed = case["crew"]
            sent_at = seeder.ago(CREW_SENT[case["name"]])
            await seeder.put(
                Intervention,
                f"demo-intervention-{case['name']}",
                at=sent_at,
                updated_at=seeder.ago(case["updated"]),
                incident_id=incident_id,
                intervention_type=kind,
                dispatched_at=sent_at,
                executed_at=seeder.ago(executed) if executed is not None else None,
                completed_at=seeder.ago(completed) if completed is not None else None,
                executing_agency=agency,
                action_summary=summary,
            )


async def put_report(
    seeder: Seeder,
    account_ids: dict[str, str],
    name: str,
    hours_ago: float,
    status: str,
    category: str,
    location: tuple[float, float],
    address: str,
    pincode: str,
    level: str,
    description: str,
    incident_id: str | None = None,
) -> None:
    await seeder.put(
        CitizenReport,
        f"demo-report-{name}",
        at=seeder.ago(hours_ago),
        user_id=account_ids["CITIZEN"],
        tier="OBSERVED",
        latitude=location[0],
        longitude=location[1],
        address_text=address,
        pincode=pincode,
        location_precision="ADDRESS",
        emission_level=level,
        category=category,
        description=description,
        media_urls=[],
        status=status,
        incident_id=incident_id,
    )


async def seed_current_risk(seeder: Seeder) -> None:
    sites = SensitiveSiteRepository(seeder.session)
    for name, (latitude, longitude), station in (
        ("smoke", SMOKE_LOCATION, STATIONS[0]),
        ("dust", DUST_LOCATION, STATIONS[1]),
    ):
        receptors = await sites.count_within_radius(latitude, longitude)
        aqi, pollutant = india_aqi(station[4][-1], station[5][-1])
        score, severity = score_risk(aqi, receptors)
        await seeder.put(
            RiskAssessment,
            f"demo-risk-{name}",
            latitude=latitude,
            longitude=longitude,
            risk_score=score,
            severity=severity,
            population_vulnerability_index=sensitivity_index(receptors),
            sensitive_receptors_count=receptors,
            dominant_pollutant=pollutant,
            calculated_at=seeder.now,
        )


async def seed(now: datetime | None = None) -> None:
    if settings.ENVIRONMENT.lower() not in {"development", "demo"}:
        raise RuntimeError("Demo records can only be seeded in development or demo")
    # Whole hours, so two runs in the same hour write exactly the same rows.
    now = (now or datetime.now(UTC)).replace(minute=0, second=0, microsecond=0)
    async with AsyncSessionLocal() as session:
        seeder = Seeder(session, now)
        await seeder.put(
            Organization,
            DEMO_ORG_ID,
            name="Chhatrapati Sambhajinagar Municipal Corporation",
            jurisdiction_code="MH-CSN-DEMO",
            department="Environment Cell",
            contact_email="environment@climax.demo",
        )
        await session.flush()
        account_ids = await seeder.accounts()
        await seed_stations(seeder)
        for suffix, name, kind, latitude, longitude, ward in SITES:
            await seeder.put(
                SensitiveSite,
                f"demo-{suffix}",
                name=name,
                type=kind,
                latitude=latitude,
                longitude=longitude,
                ward=ward,
            )
        await session.flush()
        await seed_smoke_story(seeder, account_ids)
        await seed_open_incident(seeder, account_ids)
        await seed_queue(seeder, account_ids)
        for report in WAITING_REPORTS:
            await put_report(seeder, account_ids, *report)
        await seed_current_risk(seeder)
        await session.flush()
        await seeder.remove_automatic_incidents()
        await seeder.remove_stale()
        await session.commit()

    await cache.delete_pattern("predictions:*")
    await cache.delete_pattern("risk:*")
    written = ", ".join(
        f"{len(ids)} {model.__tablename__.replace('_', ' ')}"
        for model, ids in seeder.written.items()
    )
    print(f"Seeded ClimaX sample data: {len(ACCOUNTS)} demo accounts, {written}.")


if __name__ == "__main__":
    asyncio.run(seed())
