from datetime import datetime

from repositories.base import BaseRepository
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from models.entities import EnvironmentalObservation, Sensor


class ObservationRepository(BaseRepository):
    def __init__(self, session: AsyncSession):
        super().__init__(session, EnvironmentalObservation)

    async def latest_aqi_near(
        self, latitude: float, longitude: float, radius_m: float, since: datetime, until: datetime
    ) -> EnvironmentalObservation | None:
        """Return the newest valid AQI reading from the nearest station that has one."""
        point = func.Geography(func.ST_SetSRID(func.ST_MakePoint(longitude, latitude), 4326))
        station = func.Geography(Sensor.geom)
        return await self.session.scalar(
            select(EnvironmentalObservation)
            .join(Sensor, Sensor.id == EnvironmentalObservation.sensor_id)
            .where(
                EnvironmentalObservation.aqi.is_not(None),
                EnvironmentalObservation.quality_flag == "VALID",
                EnvironmentalObservation.timestamp.between(since, until),
                Sensor.is_active.is_(True),
                func.ST_DWithin(station, point, radius_m),
            )
            .order_by(
                func.ST_Distance(station, point), EnvironmentalObservation.timestamp.desc()
            )
            .limit(1)
        )
