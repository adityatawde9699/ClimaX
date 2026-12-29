from repositories.base import BaseRepository
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from models.entities import SensitiveSite

DEFAULT_RADIUS_M = 1000


class SensitiveSiteRepository(BaseRepository):
    def __init__(self, session: AsyncSession):
        super().__init__(session, SensitiveSite)

    async def count_within_radius(
        self, latitude: float, longitude: float, radius_m: float = DEFAULT_RADIUS_M
    ) -> int:
        point = func.ST_SetSRID(func.ST_MakePoint(longitude, latitude), 4326)
        statement = (
            select(func.count())
            .select_from(SensitiveSite)
            .where(func.ST_DWithin(func.Geography(SensitiveSite.geom), func.Geography(point), radius_m))
        )
        return await self.session.scalar(statement) or 0

    async def named_in(self, address: str) -> SensitiveSite | None:
        """The site whose full name appears in the address. The longest name wins."""
        name = func.lower(SensitiveSite.name)
        return await self.session.scalar(
            select(SensitiveSite)
            .where(func.strpos(address.lower(), name) > 0)
            .order_by(func.length(SensitiveSite.name).desc(), SensitiveSite.id)
            .limit(1)
        )
