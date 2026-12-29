"""One AQI value for each day of a month, from station readings."""

from collections import defaultdict
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import Date, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from models.entities import EnvironmentalObservation
from services.aqi import india_aqi

LOCAL_TIME = ZoneInfo("Asia/Kolkata")


class AqiCalendarService:
    async def month(
        self, session: AsyncSession, year: int, month: int, sensor_id: str | None = None
    ) -> list[dict]:
        """Average each station's day first, as the AQI is defined, then average the stations.

        Days without a valid particulate reading are left out.
        """
        first = date(year, month, 1)
        following = (first + timedelta(days=32)).replace(day=1)
        reading = EnvironmentalObservation
        day = cast(func.timezone(LOCAL_TIME.key, reading.timestamp), Date).label("day")
        statement = (
            select(
                day,
                func.avg(reading.pm25),
                func.avg(reading.pm10),
                func.count(),
            )
            .where(
                reading.timestamp >= datetime(first.year, first.month, 1, tzinfo=LOCAL_TIME),
                reading.timestamp < datetime(following.year, following.month, 1, tzinfo=LOCAL_TIME),
                reading.quality_flag == "VALID",
            )
            .group_by(reading.sensor_id, day)
        )
        if sensor_id:
            statement = statement.where(reading.sensor_id == sensor_id)
        days: dict[date, list[tuple[int, str, int]]] = defaultdict(list)
        for on, pm25, pm10, count in await session.execute(statement):
            index = india_aqi(pm25, pm10)
            if index is not None:
                days[on].append((*index, count))
        return [
            {
                "date": on.isoformat(),
                "aqi": round(sum(item[0] for item in stations) / len(stations)),
                # The pollutant behind the worst station that day.
                "dominant_pollutant": max(stations)[1],
                "stations": len(stations),
                "readings": sum(item[2] for item in stations),
            }
            for on, stations in sorted(days.items())
        ]
