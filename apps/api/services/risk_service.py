from datetime import UTC, datetime
from uuid import uuid4

from events.broker import broker
from sqlalchemy import select

from core.config import settings
from models.entities import Incident, Organization, RiskAssessment

# Sites within the search radius at which the sensitive-site term reaches its full weight.
RECEPTORS_AT_FULL_WEIGHT = 5


def sensitivity_index(receptors: int) -> float:
    return min(receptors / RECEPTORS_AT_FULL_WEIGHT, 1)


def score_risk(aqi: float, receptors: int, population_density: float = 0.5) -> tuple[float, str]:
    """Return the risk score, from 0 to 1, and its severity."""
    score = (
        min(aqi / 500, 1) * 0.4 + sensitivity_index(receptors) * 0.35 + population_density * 0.25
    )
    if score >= 0.8:
        return score, "CRITICAL"
    if score >= 0.6:
        return score, "VERY_HIGH"
    if score >= 0.4:
        return score, "HIGH"
    return score, "MODERATE"


class RiskService:
    async def evaluate(
        self,
        session,
        latitude: float,
        longitude: float,
        aqi: float,
        receptors: int,
        population_density: float = 0.5,
        dominant_pollutant: str = "PM2.5",
    ) -> RiskAssessment:
        score, severity = score_risk(aqi, receptors, population_density)
        item = RiskAssessment(
            id=str(uuid4()),
            latitude=latitude,
            longitude=longitude,
            risk_score=score,
            severity=severity,
            population_vulnerability_index=sensitivity_index(receptors),
            sensitive_receptors_count=receptors,
            dominant_pollutant=dominant_pollutant,
            calculated_at=datetime.now(UTC),
        )
        session.add(item)
        incident = await self._create_incident_for_extreme_risk(session, item)
        await session.commit()
        await session.refresh(item)
        if incident is not None:
            await broker.publish(
                "incident.created",
                {"id": incident.id, "severity": incident.severity, "risk_score": score},
            )
        return item

    async def _create_incident_for_extreme_risk(
        self, session, assessment: RiskAssessment
    ) -> Incident | None:
        organization_id = settings.RISK_AUTO_INCIDENT_ORGANIZATION_ID
        if assessment.severity not in {"VERY_HIGH", "CRITICAL"} or not organization_id:
            return None
        if await session.get(Organization, organization_id) is None:
            return None
        existing = await session.scalar(
            select(Incident).where(
                Incident.organization_id == organization_id,
                Incident.status.not_in(("RESOLVED", "DISMISSED")),
                Incident.category == "OTHER",
                Incident.latitude.between(assessment.latitude - 0.01, assessment.latitude + 0.01),
                Incident.longitude.between(
                    assessment.longitude - 0.01, assessment.longitude + 0.01
                ),
            )
        )
        if existing is not None:
            return None
        incident = Incident(
            id=str(uuid4()),
            organization_id=organization_id,
            title=f"Automatic {assessment.severity.lower().replace('_', ' ')} risk incident",
            status="OPEN",
            severity=assessment.severity,
            category="OTHER",
            latitude=assessment.latitude,
            longitude=assessment.longitude,
            geom=f"SRID=4326;POINT({assessment.longitude} {assessment.latitude})",
            risk_score=assessment.risk_score,
        )
        session.add(incident)
        await session.flush()
        return incident
