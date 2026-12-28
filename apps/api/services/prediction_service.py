from datetime import UTC, datetime, timedelta
from uuid import uuid4

from integrations.air_quality_adapter import AirQualityAdapter, AirQualityForecast
from integrations.vertex_adapter import VertexAdapter
from repositories.predictions import PredictionRepository

from core.config import settings
from models.entities import Prediction
from services.aqi import india_aqi

# CPCB needs at least 16 of the 24 hours before it reports an AQI.
AVERAGING_HOURS = 24
MINIMUM_HOURS = 16

PREDICTION_FIELDS = (
    "latitude",
    "longitude",
    "forecast_timestamp",
    "horizon_hours",
    "predicted_pm25",
    "predicted_aqi",
    "confidence_interval_low",
    "confidence_interval_high",
    "explanation",
)


def _mean(values: list[float | None]) -> float | None:
    present = [value for value in values if value is not None]
    return sum(present) / len(present) if len(present) >= MINIMUM_HOURS else None


def forecast_at_horizon(
    forecast: AirQualityForecast, latitude: float, longitude: float, horizon: int, now: datetime
) -> dict:
    """Read one horizon from an hourly forecast, with the AQI on the 24 hours that end there."""
    target = now + timedelta(hours=horizon)
    hour = min(
        (item for item in forecast.hours if item.timestamp >= target),
        key=lambda item: item.timestamp,
        default=None,
    )
    if hour is None or hour.pm25 is None:
        raise ValueError(f"No PM2.5 forecast {horizon} hours ahead")
    window = [
        item
        for item in forecast.hours
        if hour.timestamp - timedelta(hours=AVERAGING_HOURS) < item.timestamp <= hour.timestamp
    ]
    pm25_mean = _mean([item.pm25 for item in window])
    pm10_mean = _mean([item.pm10 for item in window])
    result = india_aqi(pm25_mean, pm10_mean)
    if result is None:
        raise ValueError(f"Too few hours to calculate the AQI {horizon} hours ahead")
    aqi, dominant_pollutant = result
    return {
        "latitude": latitude,
        "longitude": longitude,
        "forecast_timestamp": hour.timestamp,
        "horizon_hours": horizon,
        "predicted_pm25": hour.pm25,
        "predicted_aqi": aqi,
        # Neither provider publishes a spread, so there is no interval to report.
        "confidence_interval_low": None,
        "confidence_interval_high": None,
        "explanation": {
            "source": forecast.source,
            "method": "India National AQI (CPCB) on the 24-hour average ending at the forecast hour",
            "dominant_pollutant": dominant_pollutant,
            "pm25_24h_mean": None if pm25_mean is None else round(pm25_mean, 1),
            "pm10_24h_mean": None if pm10_mean is None else round(pm10_mean, 1),
        },
    }


class PredictionService:
    def __init__(self, repository: PredictionRepository):
        self.repository = repository
        self.vertex = VertexAdapter()
        self.air_quality = AirQualityAdapter()

    async def generate_forecast(
        self, latitude: float, longitude: float, horizons: list[int] | None = None
    ) -> list[Prediction]:
        horizons = horizons or [6, 24, 72]
        try:
            if settings.VERTEX_AI_ENDPOINT_POLLUTION_PREDICTION:
                values = [
                    await self.vertex.query_plume_prediction(
                        {"latitude": latitude, "longitude": longitude, "horizon_hours": horizon}
                    )
                    for horizon in horizons
                ]
            else:
                forecast = await self.air_quality.get_forecast(latitude, longitude)
                now = datetime.now(UTC)
                values = [
                    forecast_at_horizon(forecast, latitude, longitude, horizon, now)
                    for horizon in horizons
                ]
        except Exception as exc:
            raise RuntimeError("Prediction provider is unavailable") from exc
        return [
            await self.repository.create(
                {
                    "id": str(uuid4()),
                    "tier": "PREDICTED",
                    **{key: value[key] for key in PREDICTION_FIELDS},
                }
            )
            for value in values
        ]
