"""
Reports API Router — /api/v1/reports
Boundary for citizen environmental reports and multimedia submissions.
Implementation scheduled for Phase 4.
"""

from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from integrations.gcs_adapter import GCSAdapter
from pydantic import BaseModel, Field
from repositories.sensitive_sites import SensitiveSiteRepository
from security.jwt import require_roles
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from core.config import settings
from core.database import get_db
from models.entities import CitizenReport, User
from schemas.base import ApiResponse, PaginatedResponse
from schemas.entities import CitizenReportCreate, CitizenReportRead
from services.place_service import PlaceService
from services.risk_service import RiskService

router = APIRouter(prefix="/reports", tags=["Citizen Reports"])

# Officers act on reports; they do not send them.
reporter = require_roles("CITIZEN", "RESEARCHER")

ALLOWED_REPORT_MEDIA_TYPES = {"image/jpeg", "image/png", "image/webp", "video/mp4"}
ALLOWED_REPORT_EXTENSIONS = {
    "image/jpeg": {".jpg", ".jpeg"},
    "image/png": {".png"},
    "image/webp": {".webp"},
    "video/mp4": {".mp4"},
}


class ReportUploadRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    content_type: str
    size_bytes: int = Field(gt=0)


def serialize_report(item: CitizenReport) -> dict:
    return {
        "id": item.id,
        "user_id": item.user_id,
        "tier": item.tier,
        "location": {"latitude": item.latitude, "longitude": item.longitude},
        "address_text": item.address_text,
        "pincode": item.pincode,
        "location_precision": item.location_precision,
        "matched_place": item.matched_place,
        "emission_level": item.emission_level,
        "category": item.category,
        "description": item.description,
        "media_urls": item.media_urls,
        "status": item.status,
        "incident_id": item.incident_id,
        "created_at": item.created_at,
    }


@router.post(
    "/",
    response_model=ApiResponse[CitizenReportRead],
    summary="Submit a citizen environmental report",
)
async def submit_citizen_report(
    report: CitizenReportCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(reporter),
):
    if report.location is not None:
        latitude, longitude = report.location.latitude, report.location.longitude
        precision, matched_place = "DEVICE", None
    else:
        try:
            place = await PlaceService(SensitiveSiteRepository(db)).find(
                report.address_text, report.pincode
            )
        except RuntimeError as exc:
            raise HTTPException(
                503, "Address search is not responding. Use your current location, or try again."
            ) from exc
        if place is None:
            raise HTTPException(
                422,
                "We could not find this address in the city. Add a nearby landmark or the "
                "pincode, or use your current location.",
            )
        latitude, longitude = place.latitude, place.longitude
        precision, matched_place = place.precision, place.name
    item = CitizenReport(
        id=str(uuid4()),
        user_id=user.id,
        latitude=latitude,
        longitude=longitude,
        geom=f"SRID=4326;POINT({longitude} {latitude})",
        address_text=report.address_text,
        pincode=report.pincode,
        location_precision=precision,
        matched_place=matched_place,
        emission_level=report.emission_level.value if report.emission_level else None,
        category=report.category.value,
        description=report.description,
        media_urls=report.media_urls,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    # The middle of a suburb or pincode can be kilometres from the smoke, so it proves nothing.
    if precision != "AREA":
        await RiskService().check_report(db, item)
    return ApiResponse(data=serialize_report(item))


@router.get(
    "/", response_model=PaginatedResponse[CitizenReportRead], summary="List citizen reports"
)
async def list_citizen_reports(
    status: str | None = None,
    bbox: str | None = Query(default=None, description="west,south,east,north"),
    db: AsyncSession = Depends(get_db),
):
    statement = select(CitizenReport).order_by(CitizenReport.created_at.desc())
    if status:
        statement = statement.where(CitizenReport.status == status)
    if bbox:
        try:
            west, south, east, north = (float(value) for value in bbox.split(","))
        except ValueError as error:
            raise HTTPException(422, "bbox must be west,south,east,north") from error
        envelope = func.ST_MakeEnvelope(west, south, east, north, 4326)
        statement = statement.where(func.ST_Intersects(CitizenReport.geom, envelope))
    items = (await db.scalars(statement)).all()
    data = [serialize_report(item) for item in items]
    return PaginatedResponse(data=data, total=len(data))


@router.post("/upload-url", response_model=ApiResponse[dict])
async def create_report_upload_url(
    payload: ReportUploadRequest,
    user: User = Depends(reporter),
):
    if payload.content_type not in ALLOWED_REPORT_MEDIA_TYPES:
        raise HTTPException(422, "Unsupported report media type")
    extension = Path(payload.filename).suffix.lower()
    if extension not in ALLOWED_REPORT_EXTENSIONS[payload.content_type]:
        raise HTTPException(422, "Filename extension does not match the report media type")
    if payload.size_bytes > settings.MAX_REPORT_UPLOAD_BYTES:
        raise HTTPException(413, "Report media exceeds the configured upload limit")
    object_name = f"citizen-reports/{user.id}/{uuid4()}{extension}"
    try:
        upload_url = await run_in_threadpool(
            GCSAdapter().generate_signed_upload_url, object_name, payload.content_type
        )
    except Exception as exc:
        raise HTTPException(503, "Media storage is not configured or unavailable") from exc
    return ApiResponse(
        data={
            "upload_url": upload_url,
            "media_uri": f"gs://{settings.GCS_BUCKET}/{object_name}",
            "expires_in_seconds": 900,
            "required_headers": {"Content-Type": payload.content_type},
        }
    )


@router.get(
    "/{report_id}", response_model=ApiResponse[CitizenReportRead], summary="Get a citizen report"
)
async def get_citizen_report(report_id: str, db: AsyncSession = Depends(get_db)):
    item = await db.get(CitizenReport, report_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Citizen report not found")
    return ApiResponse(data=serialize_report(item))
