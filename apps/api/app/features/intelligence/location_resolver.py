"""
Resolve free-text US locations via OpenStreetMap Nominatim (with Census fallback).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field

import httpx

logger = logging.getLogger(__name__)


@dataclass
class LocationSearchResult:
    """Structured geocoding result for a US location."""

    display_name: str
    city: str
    county: str
    state: str
    state_code: str
    zip_codes: list[str]
    lat: float
    lon: float
    metro_area: str
    population: int | None
    is_ambiguous: bool
    alternatives: list[dict] = field(default_factory=list)


class LocationResolver:
    """
    Resolves user-typed location strings to structured geographic data.
    Uses OpenStreetMap Nominatim (free; User-Agent required).
    Falls back to US Census Geocoder when Nominatim returns nothing.
    """

    NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
    CENSUS_GEOCODER_URL = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"

    HEADERS = {
        "User-Agent": "SalesNest-Intelligence/1.0 (https://salesnest.io; contact@salesnest.io)",
        "Accept-Language": "en",
    }

    STATE_CODES = {
        "Alabama": "AL",
        "Alaska": "AK",
        "Arizona": "AZ",
        "Arkansas": "AR",
        "California": "CA",
        "Colorado": "CO",
        "Connecticut": "CT",
        "Delaware": "DE",
        "Florida": "FL",
        "Georgia": "GA",
        "Hawaii": "HI",
        "Idaho": "ID",
        "Illinois": "IL",
        "Indiana": "IN",
        "Iowa": "IA",
        "Kansas": "KS",
        "Kentucky": "KY",
        "Louisiana": "LA",
        "Maine": "ME",
        "Maryland": "MD",
        "Massachusetts": "MA",
        "Michigan": "MI",
        "Minnesota": "MN",
        "Mississippi": "MS",
        "Missouri": "MO",
        "Montana": "MT",
        "Nebraska": "NE",
        "Nevada": "NV",
        "New Hampshire": "NH",
        "New Jersey": "NJ",
        "New Mexico": "NM",
        "New York": "NY",
        "North Carolina": "NC",
        "North Dakota": "ND",
        "Ohio": "OH",
        "Oklahoma": "OK",
        "Oregon": "OR",
        "Pennsylvania": "PA",
        "Rhode Island": "RI",
        "South Carolina": "SC",
        "South Dakota": "SD",
        "Tennessee": "TN",
        "Texas": "TX",
        "Utah": "UT",
        "Vermont": "VT",
        "Virginia": "VA",
        "Washington": "WA",
        "West Virginia": "WV",
        "Wisconsin": "WI",
        "Wyoming": "WY",
        "District of Columbia": "DC",
    }

    def _state_to_code(self, state_name: str) -> str:
        s = (state_name or "").strip()
        if len(s) == 2 and s.isalpha():
            return s.upper()
        return self.STATE_CODES.get(s, s[:2].upper() if len(s) >= 2 else s)

    def _infer_metro(self, city: str, state: str, county: str, display_name: str) -> str:
        if county:
            return f"{county} region, {state}"
        if city and state:
            return f"{city} area, {state}"
        return display_name[:120] if display_name else "Regional market"

    def _extract_city_state(self, addr: dict) -> tuple[str, str, str, list[str]]:
        city = (
            addr.get("city")
            or addr.get("town")
            or addr.get("village")
            or addr.get("hamlet")
            or addr.get("municipality")
            or ""
        )
        if isinstance(city, list):
            city = city[0] if city else ""
        state = (addr.get("state") or "").strip()
        if isinstance(state, list):
            state = state[0] if state else ""
        county = (addr.get("county") or "").replace(" County", "").strip()
        if isinstance(county, list):
            county = county[0] if county else ""
        postcode = addr.get("postcode")
        zips: list[str] = []
        if isinstance(postcode, list):
            zips = [str(z) for z in postcode if z][:5]
        elif postcode:
            zips = [str(postcode)]
        if not city and zips:
            city = f"ZIP {zips[0]}"
        return city, state, county, zips

    async def resolve(self, query: str) -> list[LocationSearchResult]:
        q = (query or "").strip()
        if len(q) < 2:
            return []
        results = await self._nominatim_search(q)
        if not results:
            results = await self._census_geocoder_fallback(q)
        return results

    async def _nominatim_search(self, query: str) -> list[LocationSearchResult]:
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.get(
                    self.NOMINATIM_URL,
                    params={
                        "q": query,
                        "format": "json",
                        "addressdetails": 1,
                        "limit": 8,
                        "countrycodes": "us",
                    },
                    headers=self.HEADERS,
                )
                resp.raise_for_status()
                data = resp.json()
        except Exception as e:
            logger.warning("Nominatim search failed: %s", e)
            return []

        if not isinstance(data, list) or not data:
            return []

        parsed: list[LocationSearchResult] = []
        for item in data:
            addr = item.get("address") or {}
            if not isinstance(addr, dict):
                continue
            city, state, county, zips = self._extract_city_state(addr)
            if not state:
                continue
            state_code = self._state_to_code(state)
            display = item.get("display_name") or f"{city}, {state}"
            try:
                lat = float(item["lat"])
                lon = float(item["lon"])
            except (KeyError, TypeError, ValueError):
                continue
            metro = self._infer_metro(city, state, county, display)
            parsed.append(
                LocationSearchResult(
                    display_name=display[:200],
                    city=city or display.split(",")[0].strip(),
                    county=county,
                    state=state,
                    state_code=state_code,
                    zip_codes=zips,
                    lat=lat,
                    lon=lon,
                    metro_area=metro,
                    population=None,
                    is_ambiguous=False,
                    alternatives=[],
                )
            )

        if not parsed:
            return []

        ambiguous = len(parsed) > 1
        alts: list[dict] = []
        for a in data[1:4]:
            aa = a.get("address") if isinstance(a.get("address"), dict) else {}
            c, st, _, _ = self._extract_city_state(aa)
            if st:
                alts.append(
                    {
                        "display": a.get("display_name", f"{c}, {st}"),
                        "lat": a.get("lat"),
                        "lon": a.get("lon"),
                    }
                )

        for p in parsed:
            p.is_ambiguous = ambiguous
            p.alternatives = alts
        return parsed[:5]

    async def _census_geocoder_fallback(self, query: str) -> list[LocationSearchResult]:
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.get(
                    self.CENSUS_GEOCODER_URL,
                    params={
                        "address": query,
                        "benchmark": "Public_AR_Current",
                        "format": "json",
                    },
                )
                resp.raise_for_status()
                data = resp.json()
        except Exception as e:
            logger.warning("Census geocoder failed: %s", e)
            return []

        matches = data.get("result", {}).get("addressMatches", []) if isinstance(data, dict) else []
        if not matches:
            return []

        out: list[LocationSearchResult] = []
        ambiguous = len(matches) > 1
        for match in matches[:5]:
            coords = match.get("coordinates") or {}
            comps = match.get("addressComponents") or {}
            lat = float(coords.get("y", 0))
            lon = float(coords.get("x", 0))
            city = (comps.get("city") or comps.get("placeName") or "").strip()
            st = (comps.get("state") or "").strip()
            z = comps.get("zip") or comps.get("ZIP") or ""
            zips = [str(z)] if z else []
            matched = match.get("matchedAddress") or query
            state_code = st if len(st) == 2 else self._state_to_code(st)
            if not st and not city:
                continue
            out.append(
                LocationSearchResult(
                    display_name=str(matched)[:200],
                    city=city or "Unknown",
                    county="",
                    state=st if len(st) > 2 else "",
                    state_code=state_code,
                    zip_codes=zips,
                    lat=lat,
                    lon=lon,
                    metro_area=f"{city} area" if city else "Regional market",
                    population=None,
                    is_ambiguous=ambiguous,
                    alternatives=[],
                )
            )
        if out:
            for p in out:
                p.is_ambiguous = ambiguous
        return out
