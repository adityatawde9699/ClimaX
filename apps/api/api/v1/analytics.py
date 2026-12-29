from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from models.entities import Alert, CitizenReport, EnvironmentalObservation, Incident, Intervention
from schemas.base import ApiResponse, PaginatedResponse
from services.aqi_calendar_service import AqiCalendarService
from services.measurement_service import MeasurementService

router = APIRouter(prefix="/analytics", tags=["Analytics & Research"])


@router.get("/summary", response_model=ApiResponse[dict])
async def summary(db: AsyncSession = Depends(get_db)):
    async def count(model):
        return await db.scalar(select(func.count()).select_from(model)) or 0

    return ApiResponse(
        data={
            "observations": await count(EnvironmentalObservation),
            "reports": await count(CitizenReport),
            "incidents": await count(Incident),
            "alerts": await count(Alert),
            "interventions": await count(Intervention),
        }
    )


@router.get("/aqi-calendar", response_model=PaginatedResponse[dict])
async def aqi_calendar(
    year: Annotated[int, Query(ge=2000, le=2100)],
    month: Annotated[int, Query(ge=1, le=12)],
    sensor_id: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    """The average AQI of each day in a month, for one station or for all of them."""
    days = await AqiCalendarService().month(db, year, month, sensor_id)
    return PaginatedResponse(data=days, total=len(days))


@router.get("/intervention-effectiveness", response_model=ApiResponse[dict])
async def intervention_effectiveness(db: AsyncSession = Depends(get_db)):
    completed = (
        await db.scalar(
            select(func.count())
            .select_from(Intervention)
            .where(Intervention.completed_at.is_not(None))
        )
        or 0
    )
    total = await db.scalar(select(func.count()).select_from(Intervention)) or 0
    measured = [
        item
        for item in await MeasurementService().measure_completed(db)
        if item.delta_pm25_percent is not None
    ]

    def average(values: list[float]) -> float | None:
        return sum(values) / len(values) if values else None

    return ApiResponse(
        data={
            "total": total,
            "completed": completed,
            "completion_rate": completed / total if total else 0,
            # Completed interventions with readings both before and after.
            "measured": len(measured),
            "average_pm25_change": average([item.delta_pm25 for item in measured]),
            "average_pm25_change_percent": average([item.delta_pm25_percent for item in measured]),
        }
    )
