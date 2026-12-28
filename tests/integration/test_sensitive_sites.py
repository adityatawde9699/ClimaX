import os
from uuid import uuid4

import pytest
from repositories.sensitive_sites import SensitiveSiteRepository
from sqlalchemy.exc import IntegrityError

from models.entities import SensitiveSite

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_DATABASE_TESTS") != "1",
    reason="requires PostgreSQL/PostGIS and migrated schema",
)

# Mid-ocean, so rows from other tests or a seeded database cannot affect the count.
LATITUDE, LONGITUDE = 5.0, 60.0
METRES_PER_DEGREE = 110_574


def site(metres_north: float, site_type: str = "SCHOOL") -> SensitiveSite:
    latitude = LATITUDE + metres_north / METRES_PER_DEGREE
    return SensitiveSite(
        id=str(uuid4()),
        name="Test site",
        type=site_type,
        latitude=latitude,
        longitude=LONGITUDE,
        geom=f"SRID=4326;POINT({LONGITUDE} {latitude})",
    )


@pytest.mark.asyncio
async def test_counts_only_sites_inside_the_radius(database):
    database.add_all([site(0), site(500, "HOSPITAL"), site(950), site(1100), site(5000)])
    await database.flush()
    repository = SensitiveSiteRepository(database)
    assert await repository.count_within_radius(LATITUDE, LONGITUDE) == 3
    assert await repository.count_within_radius(LATITUDE, LONGITUDE, 100) == 1
    assert await repository.count_within_radius(LATITUDE, LONGITUDE, 6000) == 5
    assert await repository.count_within_radius(LATITUDE + 1, LONGITUDE) == 0


@pytest.mark.asyncio
async def test_rejects_other_site_types(database):
    database.add(site(0, "FACTORY"))
    with pytest.raises(IntegrityError):
        await database.flush()
