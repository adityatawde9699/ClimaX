"""
ClimaX Entity Request/Response Schemas
Defines the Pydantic DTO contracts for all 16 domain entities.
"""

from datetime import datetime
from enum import Enum
from typing import Any

from pydantic import BaseModel, Field, field_validator, model_validator

from schemas.ai import (
    AIExplanationSchema,
    InformationTier,
    PollutionCategory,
    VerificationStatus,
)
from schemas.base import CoordinatesDTO


class UserRole(str, Enum):
    CITIZEN = "CITIZEN"
    AUTHORITY = "AUTHORITY"
    RESEARCHER = "RESEARCHER"
    ADMIN = "ADMIN"


class IncidentStatus(str, Enum):
    OPEN = "OPEN"
    INVESTIGATING = "INVESTIGATING"
    DISPATCHED = "DISPATCHED"
    MITIGATED = "MITIGATED"
    RESOLVED = "RESOLVED"
    DISMISSED = "DISMISSED"


class IncidentSeverity(str, Enum):
    LOW = "LOW"
    MODERATE = "MODERATE"
    HIGH = "HIGH"
    VERY_HIGH = "VERY_HIGH"
    CRITICAL = "CRITICAL"


class EmissionLevel(str, Enum):
    LOW = "LOW"
    MODERATE = "MODERATE"
    HIGH = "HIGH"


class LocationPrecision(str, Enum):
    DEVICE = "DEVICE"
    ADDRESS = "ADDRESS"
    AREA = "AREA"


class AlertChannel(str, Enum):
    IN_APP = "IN_APP"
    SMS = "SMS"
    PUSH = "PUSH"
    EMAIL = "EMAIL"
    MUNICIPAL_BROADCAST = "MUNICIPAL_BROADCAST"


class SensorType(str, Enum):
    GOVERNMENT_STATION = "GOVERNMENT_STATION"
    IOT_LOW_COST = "IOT_LOW_COST"
    COMMUNITY = "COMMUNITY"
    SATELLITE_PIXEL = "SATELLITE_PIXEL"


# 1. User DTOs
class UserBase(BaseModel):
    email: str
    full_name: str
    role: UserRole = UserRole.CITIZEN
    organization_id: str | None = None
    preferred_language: str = "en"


class UserCreate(UserBase):
    password: str = Field(..., min_length=12, max_length=72)


class OfficerRead(BaseModel):
    id: str
    full_name: str


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    role: UserRole | None = None
    organization_id: str | None = None
    preferred_language: str | None = Field(default=None, min_length=2, max_length=10)
    is_active: bool | None = None


class UserRead(UserBase):
    id: str
    is_active: bool
    created_at: datetime


# 2. Organization DTOs
class OrganizationRead(BaseModel):
    id: str
    name: str
    jurisdiction_code: str
    department: str
    contact_email: str
    created_at: datetime


# 3. DataSource DTOs
class DataSourceRead(BaseModel):
    id: str
    name: str
    source_type: str
    provider: str
    refresh_interval_seconds: int
    is_active: bool
    created_at: datetime


# 4. Sensor DTOs
class SensorRead(BaseModel):
    id: str
    data_source_id: str
    external_sensor_id: str
    sensor_type: SensorType
    model_name: str
    location_name: str | None = None
    location: CoordinatesDTO
    is_calibrated: bool
    is_active: bool
    last_ping_at: datetime | None = None


# 5. EnvironmentalObservation DTOs
class EnvironmentalObservationCreate(BaseModel):
    sensor_id: str
    timestamp: datetime
    pm25: float | None = None
    pm10: float | None = None
    no2: float | None = None
    so2: float | None = None
    co: float | None = None
    o3: float | None = None
    aqi: float | None = None
    temperature_c: float | None = None
    humidity_percent: float | None = None
    wind_speed_kmh: float | None = None
    wind_direction_deg: float | None = None


class EnvironmentalObservationRead(EnvironmentalObservationCreate):
    id: str
    tier: InformationTier = InformationTier.OBSERVED
    quality_flag: str = "VALID"
    created_at: datetime


# 6. CitizenReport DTOs
class CitizenReportCreate(BaseModel):
    """The place is the device's location when given, otherwise it is found from the address."""

    location: CoordinatesDTO | None = None
    address_text: str | None = Field(default=None, max_length=500)
    pincode: str | None = Field(default=None, pattern=r"^[1-9][0-9]{5}$")
    category: PollutionCategory
    emission_level: EmissionLevel | None = None
    description: str
    media_urls: list[str] = Field(default_factory=list)

    @field_validator("address_text", "pincode", mode="before")
    @classmethod
    def blank_is_missing(cls, value):
        return (value.strip() or None) if isinstance(value, str) else value

    @model_validator(mode="after")
    def has_a_place(self):
        if self.location is None and not self.address_text and not self.pincode:
            raise ValueError("Give an address, a pincode or a location")
        return self


class CitizenReportRead(BaseModel):
    id: str
    user_id: str | None = None
    tier: InformationTier = InformationTier.OBSERVED
    location: CoordinatesDTO
    address_text: str | None = None
    pincode: str | None = None
    location_precision: LocationPrecision | None = None
    matched_place: str | None = None
    category: PollutionCategory
    emission_level: EmissionLevel | None = None
    description: str
    media_urls: list[str]
    status: str
    incident_id: str | None = None
    created_at: datetime


# 7. AIAnalysis DTOs
class AIAnalysisRead(BaseModel):
    id: str
    report_id: str | None = None
    observation_id: str | None = None
    tier: InformationTier = InformationTier.INFERRED
    classification: PollutionCategory
    explanation: AIExplanationSchema
    suggested_severity: IncidentSeverity
    confidence_score: float
    created_at: datetime


# 8. PollutionEvent DTOs
class PollutionEventRead(BaseModel):
    id: str
    event_type: str
    tier: InformationTier
    start_time: datetime
    end_time: datetime | None = None
    peak_pm25: float | None = None
    affected_radius_meters: float
    severity: IncidentSeverity
    created_at: datetime


# 9. Prediction DTOs
class PredictionRead(BaseModel):
    id: str
    sensor_id: str | None = None
    target_location: CoordinatesDTO
    forecast_timestamp: datetime
    horizon_hours: int
    tier: InformationTier = InformationTier.PREDICTED
    predicted_pm25: float
    predicted_aqi: float
    confidence_interval_low: float | None = None
    confidence_interval_high: float | None = None
    explanation: AIExplanationSchema
    created_at: datetime


# 10. RiskAssessment DTOs
class RiskAssessmentRead(BaseModel):
    id: str
    location: CoordinatesDTO
    risk_score: float
    severity: IncidentSeverity
    population_vulnerability_index: float
    sensitive_receptors_count: int
    dominant_pollutant: str
    calculated_at: datetime


# 11. Alert DTOs
class AlertCreate(BaseModel):
    title: str
    message: str
    severity: IncidentSeverity
    channel: AlertChannel
    affected_radius_m: float | None = None


class AlertRead(AlertCreate):
    id: str
    is_dispatched: bool
    dispatched_at: datetime | None = None
    expires_at: datetime | None = None
    created_at: datetime


# 12. Incident DTOs
class IncidentCreate(BaseModel):
    title: str
    severity: IncidentSeverity
    category: PollutionCategory
    location: CoordinatesDTO
    assigned_officer_id: str | None = None


class IncidentRead(IncidentCreate):
    id: str
    organization_id: str
    status: IncidentStatus
    risk_score: float | None = None
    ai_analysis_id: str | None = None
    created_at: datetime
    updated_at: datetime
    resolved_at: datetime | None = None


# 13. Verification DTOs
class VerificationCreate(BaseModel):
    incident_id: str
    status: VerificationStatus
    official_notes: str
    field_photos: list[str] = Field(default_factory=list)


class VerificationRead(VerificationCreate):
    id: str
    verified_by_user_id: str
    tier: InformationTier = InformationTier.VERIFIED
    verified_at: datetime


# 14. Intervention DTOs
class InterventionCreate(BaseModel):
    incident_id: str
    intervention_type: str
    executing_agency: str
    action_summary: str


class InterventionRead(InterventionCreate):
    id: str
    dispatched_at: datetime
    executed_at: datetime | None = None
    completed_at: datetime | None = None


# 15. InterventionMeasurement DTOs
class InterventionMeasurementRead(BaseModel):
    id: str
    intervention_id: str
    pre_intervention_pm25: float
    post_intervention_pm25: float
    delta_pm25_percent: float
    evaluation_window_hours: int
    is_statistically_significant: bool
    measured_at: datetime


class InterventionEffectRead(BaseModel):
    """PM2.5 near the incident before dispatch and after it, with the readings behind each."""

    intervention_id: str
    pre_intervention_pm25: float | None
    pre_reading_count: int
    post_intervention_pm25: float | None
    post_reading_count: int
    delta_pm25: float | None
    delta_pm25_percent: float | None


# 16. AuditLog DTOs
class AuditLogRead(BaseModel):
    id: str
    user_id: str | None = None
    action: str
    entity_name: str
    entity_id: str
    ip_address: str | None = None
    changes: dict[str, Any] | None = None
    timestamp: datetime
