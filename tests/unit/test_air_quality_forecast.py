from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from integrations.air_quality_adapter import (
    AirQualityAdapter,
    AirQualityForecast,
    GoogleAirQualityProvider,
    HourlyAirQuality,
    OpenMeteoAirQualityProvider,
)

from core.config import settings
from services.aqi import india_aqi
from services.prediction_service import PredictionService, forecast_at_horizon

NOW = datetime(2026, 12, 28, 10, 20, tzinfo=UTC)


@pytest.mark.parametrize(
    ("pm25", "expected"),
    [(0, 0), (30, 50), (45, 75), (60, 100), (90, 200), (120, 300), (185, 350), (250, 400), (380, 500), (900, 500)],
)
def test_pm25_uses_cpcb_breakpoints(pm25, expected):
    assert india_aqi(pm25=pm25) == (expected, "PM2.5")


@pytest.mark.parametrize(
    ("pm10", "expected"),
    [(50, 50), (100, 100), (175, 150), (250, 200), (350, 300), (430, 400), (510, 500), (2000, 500)],
)
def test_pm10_uses_cpcb_breakpoints(pm10, expected):
    assert india_aqi(pm10=pm10) == (expected, "PM10")


def test_aqi_is_the_worst_sub_index():
    assert india_aqi(pm25=30, pm10=300) == (250, "PM10")
    assert india_aqi(pm25=120, pm10=50) == (300, "PM2.5")
    assert india_aqi() is None
    with pytest.raises(ValueError, match="negative"):
        india_aqi(pm25=-1)


def hourly(pm25=lambda offset: 60.0, start=-24, stop=74):
    base = NOW.replace(minute=0)
    return AirQualityForecast(
        "test", [HourlyAirQuality(base + timedelta(hours=i), pm25(i), 50.0) for i in range(start, stop)]
    )


def test_horizon_uses_next_full_hour_and_24_hour_average():
    # Clean until now and 120 afterwards: 6 hours ahead, 7 of the 24 hours are polluted.
    value = forecast_at_horizon(hourly(lambda i: 120.0 if i > 0 else 0.0), 19.9, 75.3, 6, NOW)
    assert value["forecast_timestamp"] == datetime(2026, 12, 28, 17, tzinfo=UTC)
    assert value["predicted_pm25"] == 120
    assert value["explanation"]["pm25_24h_mean"] == 35
    assert value["predicted_aqi"] == 58
    assert value["confidence_interval_low"] is None
    assert value["confidence_interval_high"] is None


def test_horizon_without_enough_hours_is_refused():
    with pytest.raises(ValueError, match="Too few hours"):
        forecast_at_horizon(hourly(start=0), 19.9, 75.3, 6, NOW)
    with pytest.raises(ValueError, match="No PM2.5 forecast"):
        forecast_at_horizon(hourly(stop=20), 19.9, 75.3, 72, NOW)


@pytest.mark.asyncio
async def test_service_uses_air_quality_adapter_without_vertex(monkeypatch):
    monkeypatch.setattr(settings, "VERTEX_AI_ENDPOINT_POLLUTION_PREDICTION", "")
    service = PredictionService(SimpleNamespace(create=AsyncMock(side_effect=lambda data: data)))
    base = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
    hours = [HourlyAirQuality(base + timedelta(hours=i), 90.0, 80.0) for i in range(-24, 74)]
    service.air_quality.get_forecast = AsyncMock(return_value=AirQualityForecast("test", hours))
    forecasts = await service.generate_forecast(19.8762, 75.3433)
    assert [item["horizon_hours"] for item in forecasts] == [6, 24, 72]
    assert {item["predicted_aqi"] for item in forecasts} == {200}
    service.air_quality.get_forecast.assert_awaited_once()

    service.air_quality.get_forecast = AsyncMock(side_effect=RuntimeError("offline"))
    with pytest.raises(RuntimeError, match="provider is unavailable"):
        await service.generate_forecast(19.8762, 75.3433)


@pytest.fixture
def no_redis(monkeypatch):
    monkeypatch.setattr("integrations.air_quality_adapter.cache.get", AsyncMock(return_value=None))
    monkeypatch.setattr("integrations.air_quality_adapter.cache.set", AsyncMock())
    monkeypatch.setattr(AirQualityAdapter, "_cache", {})


def mock_http(monkeypatch, handler):
    client = httpx.AsyncClient
    monkeypatch.setattr(
        "integrations.air_quality_adapter.httpx.AsyncClient",
        lambda **kwargs: client(transport=httpx.MockTransport(handler), **kwargs),
    )


@pytest.mark.asyncio
async def test_google_failure_falls_back_to_open_meteo_and_is_cached(monkeypatch, no_redis):
    monkeypatch.setattr(settings, "GOOGLE_AIR_QUALITY_API_KEY", "key")
    calls = []

    def handler(request):
        calls.append(request.url.host)
        if request.url.host == "airquality.googleapis.com":
            return httpx.Response(403)
        return httpx.Response(
            200, json={"hourly": {"time": ["2026-12-28T17:00"], "pm2_5": [41.5], "pm10": [None]}}
        )

    mock_http(monkeypatch, handler)
    adapter = AirQualityAdapter()
    first = await adapter.get_forecast(19.8762, 75.3433)
    assert first.source == OpenMeteoAirQualityProvider.name
    assert first.hours == [HourlyAirQuality(datetime(2026, 12, 28, 17, tzinfo=UTC), 41.5, None)]
    assert await adapter.get_forecast(19.8762, 75.3433) == first
    assert calls.count("air-quality-api.open-meteo.com") == 1


@pytest.mark.asyncio
async def test_google_provider_reads_history_and_every_forecast_page(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_AIR_QUALITY_API_KEY", "key")

    def hour(time, value):
        concentration = {"units": "MICROGRAMS_PER_CUBIC_METER", "value": value}
        return {"dateTime": time, "pollutants": [{"code": "pm25", "concentration": concentration}]}

    def handler(request):
        assert request.headers["X-Goog-Api-Key"] == "key"
        if request.url.path == "/v1/history:lookup":
            return httpx.Response(200, json={"hoursInfo": [hour("2026-12-28T09:00:00Z", 1)]})
        if b"pageToken" in request.content:
            return httpx.Response(200, json={"hourlyForecasts": [hour("2026-12-28T12:00:00Z", 3)]})
        page = {"hourlyForecasts": [hour("2026-12-28T11:00:00Z", 2)], "nextPageToken": "next"}
        return httpx.Response(200, json=page)

    mock_http(monkeypatch, handler)
    hours = await GoogleAirQualityProvider().fetch(19.8762, 75.3433)
    assert [item.pm25 for item in hours] == [1, 2, 3]


@pytest.mark.asyncio
async def test_all_providers_failing_raises(monkeypatch, no_redis):
    monkeypatch.setattr(settings, "GOOGLE_AIR_QUALITY_API_KEY", "")
    mock_http(monkeypatch, lambda request: httpx.Response(500))
    with pytest.raises(RuntimeError, match="unavailable"):
        await AirQualityAdapter().get_forecast(19.8762, 75.3433)
