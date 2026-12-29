"""Turns the address in a citizen's report into a point on the map."""

from integrations.geocoding_adapter import GeocodingAdapter, Place
from repositories.sensitive_sites import SensitiveSiteRepository


class PlaceService:
    def __init__(self, sites: SensitiveSiteRepository):
        self.sites = sites

    async def find(self, address: str | None, pincode: str | None) -> Place | None:
        """Use a school or hospital ClimaX already knows, otherwise look the address up online.

        Return None when nothing matches. Raise RuntimeError when no lookup service answers.
        """
        site = await self.sites.named_in(address) if address else None
        if site is not None:
            name = f"{site.name}, {site.ward}" if site.ward else site.name
            return Place(site.latitude, site.longitude, name, "ADDRESS")
        return await GeocodingAdapter().find(address, pincode)
