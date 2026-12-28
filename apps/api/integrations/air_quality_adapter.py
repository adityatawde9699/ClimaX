"""Hourly PM2.5 and PM10 forecasts from Open-Meteo, or Google when a key is configured."""

import logging
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import httpx
from integrations.cache import cache

from core.config import settings

logger = logging.getLogger(__name__)

# India's AQI is defined on 24-hour averages, so a forecast also needs the hours before now.
HISTORY_HOURS = 24
FORECAST_HOURS = 74
CACHE_TTL_SECONDS = 3600


@dataclass(frozen=True)
class HourlyAirQuality:
    timestamp: datetime
    pm25: float | None
    pm10: float | None


@dataclass(frozen=True)
class AirQualityForecast:
    source: str
    hours: list[HourlyAirQuality]


class AirQualityProvider(ABC):
    name: str

    @abstractmethod
    async def fetch(self, latitude: float, longitude: float) -> list[HourlyAirQuality]:
        """Return hourly concentrations covering the last 24 and next 72 hours."""


class OpenMeteoAirQualityProvider(AirQualityProvider):
    name = "Open-Meteo Air Quality API"

    async def fetch(self, latitude: float, longitude: float) -> list[HourlyAirQuality]:
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "hourly": "pm2_5,pm10",
            "past_hours": HISTORY_HOURS,
            "forecast_hours": FORECAST_HOURS,
            "timezone": "GMT",
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(settings.OPEN_METEO_AIR_QUALITY_URL, params=params)
            response.raise_for_status()
        hourly = response.json()["hourly"]
        return [
            HourlyAirQuality(datetime.fromisoformat(time).replace(tzinfo=UTC), pm25, pm10)
            for time, pm25, pm10 in zip(
                hourly["time"], hourly["pm2_5"], hourly["pm10"], strict=True
            )
        ]


class GoogleAirQualityProvider(AirQualityProvider):
    name = "Google Air Quality API"

    async def fetch(self, latitude: float, longitude: float) -> list[HourlyAirQuality]:
        start = datetime.now(UTC).replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
        period = {
            "startTime": start.isoformat(),
            "endTime": (start + timedelta(hours=FORECAST_HOURS - 1)).isoformat(),
        }
        body = {
            "location": {"latitude": latitude, "longitude": longitude},
            "extraComputations": ["POLLUTANT_CONCENTRATION"],
            "universalAqi": False,
        }
        headers = {"X-Goog-Api-Key": settings.GOOGLE_AIR_QUALITY_API_KEY}
        async with httpx.AsyncClient(
            base_url=settings.GOOGLE_AIR_QUALITY_BASE_URL, headers=headers, timeout=10.0
        ) as client:
            history = await self._pages(
                client, "/history:lookup", {**body, "hours": HISTORY_HOURS}, "hoursInfo"
            )
            forecast = await self._pages(
                client, "/forecast:lookup", {**body, "period": period}, "hourlyForecasts"
            )
        return [self._parse(item) for item in history + forecast]

    @staticmethod
    async def _pages(client: httpx.AsyncClient, path: str, body: dict, field: str) -> list[dict]:
        items: list[dict] = []
        token = None
        while True:
            response = await client.post(path, json={**body, "pageToken": token} if token else body)
            response.raise_for_status()
            payload = response.json()
            items.extend(payload.get(field, []))
            token = payload.get("nextPageToken")
            if not token:
                return items

    @staticmethod
    def _parse(item: dict) -> HourlyAirQuality:
        values = {
            pollutant["code"]: pollutant["concentration"]["value"]
            for pollutant in item.get("pollutants", [])
            if pollutant.get("concentration", {}).get("units") == "MICROGRAMS_PER_CUBIC_METER"
        }
        return HourlyAirQuality(
            datetime.fromisoformat(item["dateTime"]), values.get("pm25"), values.get("pm10")
        )


class AirQualityAdapter:
    _cache: dict[str, tuple[datetime, dict]] = {}

    def __init__(self, providers: list[AirQualityProvider] | None = None):
        if providers is None:
            providers = [OpenMeteoAirQualityProvider()]
            if settings.GOOGLE_AIR_QUALITY_API_KEY:
                providers.insert(0, GoogleAirQualityProvider())
        self.providers = providers

    async def get_forecast(self, latitude: float, longitude: float) -> AirQualityForecast:
        """Use the first provider that answers, so a Google failure falls back to Open-Meteo."""
        failure: Exception | None = None
        for provider in self.providers:
            key = f"air-quality:{provider.name}:{round(latitude, 3)}:{round(longitude, 3)}"
            cached = await self._read_cache(key)
            if cached is not None:
                return cached
            try:
                hours = await provider.fetch(latitude, longitude)
            except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
                logger.warning("%s failed: %s", provider.name, type(exc).__name__)
                failure = exc
                continue
            forecast = AirQualityForecast(provider.name, hours)
            await self._write_cache(key, forecast)
            return forecast
        raise RuntimeError("Air quality provider is unavailable") from failure

    async def _read_cache(self, key: str) -> AirQualityForecast | None:
        payload = await cache.get(key)
        if payload is None:
            local = self._cache.get(key)
            payload = local[1] if local and local[0] > datetime.now(UTC) else None
        if payload is None:
            return None
        return AirQualityForecast(
            payload["source"],
            [
                HourlyAirQuality(datetime.fromisoformat(time), pm25, pm10)
                for time, pm25, pm10 in payload["hours"]
            ],
        )

    async def _write_cache(self, key: str, forecast: AirQualityForecast) -> None:
        payload = {
            "source": forecast.source,
            "hours": [[h.timestamp.isoformat(), h.pm25, h.pm10] for h in forecast.hours],
        }
        self._cache[key] = (datetime.now(UTC) + timedelta(seconds=CACHE_TTL_SECONDS), payload)
        await cache.set(key, payload, CACHE_TTL_SECONDS)
