"""The AQI at a point now: a nearby station if one is reporting, otherwise the forecast."""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from integrations.air_quality_adapter import AirQualityAdapter
from repositories.observations import ObservationRepository

from services.aqi import india_aqi
from services.prediction_service import forecast_at_horizon

STATION_RADIUS_M = 5000
STATION_MAX_AGE = timedelta(hours=3)


@dataclass(frozen=True)
class CurrentAqi:
    aqi: float
    dominant_pollutant: str
    source: str


class CurrentAqiService:
    def __init__(self, repository: ObservationRepository):
        self.repository = repository
        self.air_quality = AirQualityAdapter()

    async def at(self, latitude: float, longitude: float) -> CurrentAqi:
        """Raise RuntimeError when there is neither a station reading nor a forecast."""
        now = datetime.now(UTC)
        reading = await self.repository.latest_aqi_near(
            latitude, longitude, STATION_RADIUS_M, now - STATION_MAX_AGE, now
        )
        if reading is not None:
            particulate = india_aqi(reading.pm25, reading.pm10)
            return CurrentAqi(
                reading.aqi, particulate[1] if particulate else "PM2.5", "STATION"
            )
        forecast = await self.air_quality.get_forecast(latitude, longitude)
        try:
            value = forecast_at_horizon(forecast, latitude, longitude, 0, now)
        except ValueError as exc:
            raise RuntimeError("Air quality provider returned too few hours") from exc
        return CurrentAqi(
            value["predicted_aqi"], value["explanation"]["dominant_pollutant"], "FORECAST"
        )
