"""Finds the coordinates of an address with OpenStreetMap's Nominatim, inside the service area.

Nominatim's usage policy allows one request a second, so results are cached and lookups are few.
"""

import asyncio
import logging
import re
from dataclasses import asdict, dataclass

import httpx
from integrations.cache import cache

from core.config import settings

logger = logging.getLogger(__name__)

CACHE_TTL_SECONDS = 30 * 24 * 3600
SECONDS_BETWEEN_REQUESTS = 1.0
# Nominatim ranks places from country (4) to building (30). From 27 up is a building or a place
# such as a school. Streets are 26, and only a minor one is short enough to stand for a point.
EXACT_PLACE_RANK = 27
MINOR_STREETS = {"residential", "living_street", "service", "unclassified"}
LEADING_WORDS = re.compile(r"^\s*(near|opposite|opp\.?|behind|beside|next to|in front of)\s+", re.I)


@dataclass(frozen=True)
class Place:
    latitude: float
    longitude: float
    name: str
    # ADDRESS is a building, a named place or a minor street. AREA is a suburb, main road or pincode.
    precision: str


class GeocodingAdapter:
    async def find(self, address: str | None, pincode: str | None) -> Place | None:
        """Return the best match, or None. Raise RuntimeError when the service cannot be reached."""
        address = LEADING_WORDS.sub("", address or "").strip(" ,")
        key = f"geocode:{address.lower()}:{pincode or ''}"
        cached = await cache.get(key)
        if cached is not None:
            return Place(**cached)
        # A landmark is often found by its name alone when the rest of the line is not on the map.
        queries = [address, address.split(",")[0].strip()] if address else []
        queries.append(pincode or "")
        best: Place | None = None
        for number, query in enumerate(dict.fromkeys(filter(None, queries))):
            if number:
                await asyncio.sleep(SECONDS_BETWEEN_REQUESTS)
            place = await self._search(query)
            if place is not None and (best is None or place.precision == "ADDRESS"):
                best = place
            if best is not None and best.precision == "ADDRESS":
                break
        if best is not None:
            await cache.set(key, asdict(best), CACHE_TTL_SECONDS)
        return best

    async def _search(self, query: str) -> Place | None:
        params = {
            "q": query,
            "format": "jsonv2",
            "limit": 1,
            "countrycodes": "in",
            "viewbox": settings.SERVICE_AREA_BBOX,
            "bounded": 1,
            "accept-language": "en",
        }
        try:
            async with httpx.AsyncClient(
                timeout=6.0, headers={"User-Agent": "ClimaX/0.1"}
            ) as client:
                response = await client.get(settings.GEOCODING_URL, params=params)
                response.raise_for_status()
            results = response.json()
            if not results:
                return None
            item = results[0]
            exact = item["place_rank"] >= EXACT_PLACE_RANK or (
                item.get("category") == "highway" and item.get("type") in MINOR_STREETS
            )
            return Place(
                float(item["lat"]),
                float(item["lon"]),
                item["display_name"][:500],
                "ADDRESS" if exact else "AREA",
            )
        except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
            logger.warning("Address lookup failed: %s", type(exc).__name__)
            raise RuntimeError("Address lookup is unavailable") from exc
