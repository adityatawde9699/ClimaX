import logging
from datetime import UTC, datetime
from uuid import uuid4

from events.broker import broker
from integrations.cache import cache
from repositories.observations import ObservationRepository
from repositories.sensitive_sites import SensitiveSiteRepository
from sqlalchemy import desc, func, select

from core.config import settings
from models.entities import CitizenReport, Incident, Organization, RiskAssessment
from services.current_aqi_service import CurrentAqiService

logger = logging.getLogger(__name__)

# Severities that open an incident without an officer.
EXTREME_SEVERITIES = {"VERY_HIGH", "CRITICAL"}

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
    async def evaluate_at(self, session, latitude: float, longitude: float) -> RiskAssessment:
        """Score a place from its current air and the sensitive sites around it.

        Raise RuntimeError when there is no air quality data for the place.
        """
        current = await CurrentAqiService(ObservationRepository(session)).at(latitude, longitude)
        receptors = await SensitiveSiteRepository(session).count_within_radius(latitude, longitude)
        assessment = await self.evaluate(
            session,
            latitude,
            longitude,
            aqi=current.aqi,
            receptors=receptors,
            dominant_pollutant=current.dominant_pollutant,
        )
        await cache.delete_pattern("risk:hotspots")
        return assessment

    async def check_report(self, session, report: CitizenReport) -> None:
        """Check the risk where a saved report was made, and link it to the incident that covers it.

        The report prompts the check but does not raise the score. It is already saved, so a
        failure here is logged and never reaches the person who sent it.
        """
        report_id = report.id
        try:
            assessment = await self.evaluate_at(session, report.latitude, report.longitude)
            if assessment.severity in EXTREME_SEVERITIES:
                incident = await self._open_incident_near(session, assessment)
                if incident is not None:
                    report.incident_id = incident.id
                    report.status = "LINKED"
                    await session.commit()
        except Exception:
            logger.exception("Risk check failed for report %s", report_id)
            await session.rollback()
        await session.refresh(report)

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
        if assessment.severity not in EXTREME_SEVERITIES or not organization_id:
            return None
        if await session.get(Organization, organization_id) is None:
            return None
        # Held until commit, so two reports sent at once cannot both open an incident.
        await session.scalar(select(func.pg_advisory_xact_lock(func.hashtext(organization_id))))
        if await self._open_incident_near(session, assessment) is not None:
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

    async def _open_incident_near(self, session, assessment: RiskAssessment) -> Incident | None:
        """The unfinished automatic incident within about 1 km, newest first."""
        return await session.scalar(
            select(Incident)
            .where(
                Incident.organization_id == settings.RISK_AUTO_INCIDENT_ORGANIZATION_ID,
                Incident.status.not_in(("RESOLVED", "DISMISSED")),
                Incident.category == "OTHER",
                Incident.latitude.between(assessment.latitude - 0.01, assessment.latitude + 0.01),
                Incident.longitude.between(
                    assessment.longitude - 0.01, assessment.longitude + 0.01
                ),
            )
            .order_by(desc(Incident.created_at))
            .limit(1)
        )
