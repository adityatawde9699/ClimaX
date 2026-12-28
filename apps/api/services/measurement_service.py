from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import uuid4

from repositories.interventions import InterventionRepository, MeasurementWindow, Pm25Averages

from models.entities import Intervention, InterventionMeasurement


@dataclass(frozen=True)
class MeasurementResult:
    intervention_id: str
    pre_intervention_pm25: float | None
    pre_reading_count: int
    post_intervention_pm25: float | None
    post_reading_count: int
    delta_pm25: float | None
    delta_pm25_percent: float | None


def summarise(averages: Pm25Averages) -> MeasurementResult:
    """Compare the two averages. The change stays empty until both windows have readings."""
    pre, post = averages.pre_pm25, averages.post_pm25
    comparable = pre is not None and post is not None
    return MeasurementResult(
        intervention_id=averages.intervention_id,
        pre_intervention_pm25=pre,
        pre_reading_count=averages.pre_count,
        post_intervention_pm25=post,
        post_reading_count=averages.post_count,
        delta_pm25=post - pre if comparable else None,
        delta_pm25_percent=(post - pre) / pre * 100 if comparable and pre else None,
    )


class MeasurementService:
    def __init__(self, window: MeasurementWindow | None = None):
        self.window = window or MeasurementWindow()

    async def measure(self, session, intervention_id: str) -> MeasurementResult | None:
        """Read the result now. It changes while readings from the after window still arrive."""
        rows = await InterventionRepository(session).pm25_averages(self.window, intervention_id)
        return summarise(rows[0]) if rows else None

    async def measure_completed(self, session) -> list[MeasurementResult]:
        rows = await InterventionRepository(session).pm25_averages(self.window)
        return [summarise(row) for row in rows]

    async def record_from_observations(
        self, session, intervention: Intervention
    ) -> InterventionMeasurement | None:
        result = await self.measure(session, intervention.id)
        if result is None or result.delta_pm25 is None:
            return None
        return await self.record(
            session,
            intervention.id,
            result.pre_intervention_pm25,
            result.post_intervention_pm25,
            int(self.window.after_end.total_seconds() // 3600),
        )

    async def record(
        self,
        session,
        intervention_id: str,
        pre_pm25: float,
        post_pm25: float,
        window_hours: int = 24,
    ) -> InterventionMeasurement:
        delta = ((post_pm25 - pre_pm25) / pre_pm25 * 100) if pre_pm25 else 0.0
        item = InterventionMeasurement(
            id=str(uuid4()),
            intervention_id=intervention_id,
            pre_intervention_pm25=pre_pm25,
            post_intervention_pm25=post_pm25,
            delta_pm25_percent=delta,
            evaluation_window_hours=window_hours,
            is_statistically_significant=abs(delta) >= 10,
            measured_at=datetime.now(UTC),
        )
        session.add(item)
        await session.commit()
        await session.refresh(item)
        return item
