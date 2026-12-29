from unittest.mock import AsyncMock

import httpx
import pytest
from integrations import geocoding_adapter
from integrations.geocoding_adapter import GeocodingAdapter

SCHOOL = {
    "lat": "19.87", "lon": "75.36", "place_rank": 30, "category": "amenity", "type": "school",
    "display_name": "Sant Meera School, N-3 Cidco",
}  # fmt: skip
SUBURB = {**SCHOOL, "place_rank": 19, "category": "place", "type": "suburb", "display_name": "Cidco"}
MAIN_ROAD = {**SCHOOL, "place_rank": 26, "category": "highway", "type": "trunk"}
LANE = {**SCHOOL, "place_rank": 26, "category": "highway", "type": "residential"}


@pytest.fixture
def photon():
    """What the backup service answers. None means it is down too."""
    return None


@pytest.fixture
def search(monkeypatch, photon):
    """Answer lookups from a dict of query to result, and record the queries."""
    monkeypatch.setattr(geocoding_adapter.cache, "get", AsyncMock(return_value=None))
    monkeypatch.setattr(geocoding_adapter.cache, "set", AsyncMock())
    monkeypatch.setattr(geocoding_adapter, "SECONDS_BETWEEN_REQUESTS", 0)
    answers, asked = {}, []

    async def get(self, url, params):
        if "photon" in url:
            if photon is None:
                raise httpx.ConnectError("offline")
            return httpx.Response(200, json=photon, request=httpx.Request("GET", url))
        asked.append(params["q"])
        answer = answers.get(params["q"])
        if isinstance(answer, Exception):
            raise answer
        return httpx.Response(
            200, json=[answer] if answer else [], request=httpx.Request("GET", url)
        )

    monkeypatch.setattr(httpx.AsyncClient, "get", get)
    return answers, asked


async def test_leading_words_are_dropped_and_an_exact_match_stops_the_search(search):
    answers, asked = search
    answers["Sant Meera School, N-3 CIDCO"] = SCHOOL
    place = await GeocodingAdapter().find("Near Sant Meera School, N-3 CIDCO", "431003")
    assert (place.precision, place.name) == ("ADDRESS", "Sant Meera School, N-3 Cidco")
    assert asked == ["Sant Meera School, N-3 CIDCO"]


async def test_the_landmark_alone_beats_the_area(search):
    answers, asked = search
    answers.update({"Sant Meera School, CIDCO": SUBURB, "Sant Meera School": SCHOOL})
    place = await GeocodingAdapter().find("Sant Meera School, CIDCO", None)
    assert place.precision == "ADDRESS"
    assert len(asked) == 2


@pytest.mark.parametrize(
    ("result", "precision"), [(SUBURB, "AREA"), (MAIN_ROAD, "AREA"), (LANE, "ADDRESS")]
)
async def test_only_a_small_place_counts_as_exact(search, result, precision):
    search[0]["Somewhere"] = result
    assert (await GeocodingAdapter().find("Somewhere", None)).precision == precision


async def test_a_pincode_gives_an_area_and_nothing_gives_none(search):
    search[0]["431003"] = SUBURB
    assert (await GeocodingAdapter().find("Unknown place", "431003")).precision == "AREA"
    assert await GeocodingAdapter().find("Unknown place", None) is None


async def test_an_unreachable_service_is_an_error_not_a_missing_address(search):
    search[0]["Somewhere"] = httpx.ConnectError("offline")
    with pytest.raises(RuntimeError):
        await GeocodingAdapter().find("Somewhere", None)


def feature(**properties):
    return {
        "features": [{"geometry": {"coordinates": [75.36, 19.87]}, "properties": properties}]
    }


@pytest.mark.parametrize(
    ("photon", "expected"),
    [
        (feature(type="house", name="Mall", city="City"), ("ADDRESS", "Mall, City")),
        (feature(type="district", name="Harsul"), ("AREA", "Harsul")),
        ({"features": []}, None),
    ],
)
async def test_the_backup_answers_when_the_first_service_does_not(search, photon, expected):
    search[0]["Mall"] = httpx.ReadTimeout("slow")
    place = await GeocodingAdapter().find("Mall", None)
    assert (place and (place.precision, place.name)) == expected
    if place:
        assert (place.latitude, place.longitude) == (19.87, 75.36)
