from dataclasses import dataclass
from datetime import timedelta

from repositories.base import BaseRepository
from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from models.entities import EnvironmentalObservation, Incident, Intervention, Sensor


@dataclass(frozen=True)
class MeasurementWindow:
    """Which readings count: near the incident, shortly before dispatch and well after it."""

    radius_m: float = 2000
    before: timedelta = timedelta(hours=6)
    after_start: timedelta = timedelta(hours=6)
    after_end: timedelta = timedelta(hours=24)


@dataclass(frozen=True)
class Pm25Averages:
    intervention_id: str
    pre_pm25: float | None
    pre_count: int
    post_pm25: float | None
    post_count: int


class InterventionRepository(BaseRepository):
    def __init__(self, session: AsyncSession):
        super().__init__(session, Intervention)

    async def pm25_averages(
        self, window: MeasurementWindow, intervention_id: str | None = None
    ) -> list[Pm25Averages]:
        """Average PM2.5 around each completed intervention, or around the one given."""
        reading = EnvironmentalObservation
        dispatched = Intervention.dispatched_at
        is_before = reading.timestamp.between(dispatched - window.before, dispatched)
        is_after = reading.timestamp.between(
            dispatched + window.after_start, dispatched + window.after_end
        )
        statement = (
            select(
                Intervention.id,
                func.avg(reading.pm25).filter(is_before),
                func.count(reading.id).filter(is_before),
                func.avg(reading.pm25).filter(is_after),
                func.count(reading.id).filter(is_after),
            )
            .join(Incident, Incident.id == Intervention.incident_id)
            .outerjoin(
                Sensor,
                func.ST_DWithin(
                    func.Geography(Sensor.geom), func.Geography(Incident.geom), window.radius_m
                ),
            )
            .outerjoin(
                reading,
                and_(
                    reading.sensor_id == Sensor.id,
                    reading.pm25.is_not(None),
                    reading.quality_flag == "VALID",
                    is_before | is_after,
                ),
            )
            .group_by(Intervention.id)
        )
        if intervention_id is None:
            statement = statement.where(Intervention.completed_at.is_not(None))
        else:
            statement = statement.where(Intervention.id == intervention_id)
        return [Pm25Averages(*row) for row in (await self.session.execute(statement)).all()]
