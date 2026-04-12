"""Parallel person enrichment: PDL, Census, Nominatim, FullContact → merged profile."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from typing import Any, Optional

import httpx

from app.config import settings

CURRENT_YEAR = 2026


@dataclass
class EnrichedPersonProfile:
    full_name: str = ""
    age_range: str = ""
    gender: str = ""

    city: str = ""
    state: str = ""
    zip_code: str = ""
    county: str = ""
    metro_area: str = ""
    lat: float = 0.0
    lon: float = 0.0

    zip_median_household_income: int = 0
    zip_homeownership_rate: float = 0.0
    zip_median_age: float = 0.0
    zip_unemployment_rate: float = 0.0
    zip_population: int = 0

    job_title: str = ""
    employer: str = ""
    industry: str = ""
    seniority: str = ""
    estimated_income_range: str = ""

    linkedin_url: str = ""
    facebook_profile: str = ""
    social_following_estimate: str = ""

    current_vehicle_make: str = ""
    home_ownership: str = ""
    family_size_estimate: str = ""
    lifestyle_signals: list[str] = field(default_factory=list)

    enrichment_confidence: float = 0.0
    enrichment_sources: list[str] = field(default_factory=list)
    enrichment_errors: list[str] = field(default_factory=list)


class EnrichmentOrchestrator:
    async def enrich(
        self,
        email: str = "",
        phone: str = "",
        first_name: str = "",
        last_name: str = "",
        zip_code: str = "",
        city: str = "",
        state: str = "",
    ) -> EnrichedPersonProfile:
        profile = EnrichedPersonProfile(
            full_name=f"{first_name} {last_name}".strip(),
            zip_code=zip_code,
            city=city,
            state=state,
        )

        tasks = [
            self._enrich_from_people_data_labs(email, phone, first_name, last_name),
            self._enrich_from_census_by_zip(zip_code),
            self._geocode_location(zip_code, city, state),
            self._enrich_from_fullcontact(email, phone),
        ]

        results = await asyncio.gather(*tasks, return_exceptions=True)
        pdl_data, census_data, geo_data, fc_data = results

        if isinstance(pdl_data, dict) and pdl_data:
            self._merge_pdl(profile, pdl_data)
            profile.enrichment_sources.append("people_data_labs")
        elif isinstance(pdl_data, Exception):
            profile.enrichment_errors.append(f"pdl: {str(pdl_data)[:100]}")

        if isinstance(census_data, dict) and census_data:
            self._merge_census(profile, census_data)
            profile.enrichment_sources.append("census")
        elif isinstance(census_data, Exception):
            profile.enrichment_errors.append(f"census: {str(census_data)[:100]}")

        if isinstance(geo_data, dict) and geo_data:
            self._merge_geo(profile, geo_data)
            profile.enrichment_sources.append("geocoding")
        elif isinstance(geo_data, Exception):
            profile.enrichment_errors.append(f"geocoding: {str(geo_data)[:100]}")

        if isinstance(fc_data, dict) and fc_data:
            self._merge_fullcontact(profile, fc_data)
            profile.enrichment_sources.append("fullcontact")
        elif isinstance(fc_data, Exception):
            profile.enrichment_errors.append(f"fullcontact: {str(fc_data)[:100]}")

        filled = sum(
            1
            for f in [
                profile.job_title,
                profile.employer,
                profile.estimated_income_range,
                profile.age_range,
                profile.zip_median_household_income,
                profile.city,
            ]
            if f and f != 0
        )
        profile.enrichment_confidence = filled / 6.0
        return profile

    async def _enrich_from_people_data_labs(
        self, email: str, phone: str, first_name: str, last_name: str
    ) -> dict[str, Any]:
        if not settings.PEOPLE_DATA_LABS_API_KEY:
            return {}

        params = {"api_key": settings.PEOPLE_DATA_LABS_API_KEY}
        payload: dict[str, Any] = {"min_likelihood": 3}
        if email:
            payload["email"] = email
        if phone:
            payload["phone"] = phone
        if first_name:
            payload["first_name"] = first_name
        if last_name:
            payload["last_name"] = last_name
        if len(payload) <= 1:
            return {}

        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                "https://api.peopledatalabs.com/v5/person/enrich",
                json=payload,
                params=params,
            )
            if resp.status_code == 200:
                body = resp.json()
                return body.get("data") or {}
            return {}

    def _merge_pdl(self, profile: EnrichedPersonProfile, data: dict[str, Any]) -> None:
        profile.job_title = str(data.get("job_title") or "") or profile.job_title
        employer = data.get("job_company_name")
        if not employer:
            exp = data.get("experience") or []
            if exp and isinstance(exp[0], dict):
                comp = exp[0].get("company")
                if isinstance(comp, dict):
                    employer = comp.get("name")
        profile.employer = str(employer or "") or profile.employer
        profile.industry = str(data.get("industry") or "") or profile.industry
        profile.seniority = str(data.get("job_level") or "") or profile.seniority
        profile.linkedin_url = str(data.get("linkedin_url") or "") or profile.linkedin_url
        by = data.get("birth_year")
        if by:
            try:
                profile.age_range = self._age_to_range(int(by))
            except (TypeError, ValueError):
                pass

        salary = data.get("inferred_salary") or {}
        if isinstance(salary, dict):
            low = salary.get("min") or 0
            high = salary.get("max") or 0
            try:
                low_i, high_i = int(low), int(high)
                if low_i and high_i:
                    profile.estimated_income_range = f"${low_i // 1000}K–${high_i // 1000}K"
            except (TypeError, ValueError):
                pass

    async def _enrich_from_census_by_zip(self, zip_code: str) -> dict[str, Any]:
        if not zip_code or len(zip_code) < 5:
            return {}

        zip_5 = zip_code[:5]

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                "https://api.census.gov/data/2022/acs/acs5",
                params={
                    "get": "B19013_001E,B01002_001E,B25003_002E,B25003_001E,B01003_001E",
                    "for": f"zip code tabulation area:{zip_5}",
                },
            )
            if resp.status_code != 200:
                return {}
            data = resp.json()
            if not data or len(data) < 2:
                return {}
            row = data[1]
            return {
                "median_income": int(row[0]) if row[0] and row[0] != "-666666666" else 0,
                "median_age": float(row[1]) if row[1] else 0.0,
                "owner_occupied": int(row[2]) if row[2] else 0,
                "total_housing": int(row[3]) if row[3] else 0,
                "population": int(row[4]) if row[4] else 0,
            }

    def _merge_census(self, profile: EnrichedPersonProfile, data: dict[str, Any]) -> None:
        profile.zip_median_household_income = int(data.get("median_income") or 0)
        profile.zip_median_age = float(data.get("median_age") or 0.0)
        profile.zip_population = int(data.get("population") or 0)
        total_housing = int(data.get("total_housing") or 0)
        owner_occupied = int(data.get("owner_occupied") or 0)
        if total_housing > 0:
            profile.zip_homeownership_rate = owner_occupied / total_housing

    async def _geocode_location(self, zip_code: str, city: str, state: str) -> dict[str, Any]:
        query = zip_code.strip() if zip_code else f"{city} {state}".strip()
        if not query:
            return {}

        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                "https://nominatim.openstreetmap.org/search",
                params={
                    "q": query,
                    "format": "json",
                    "addressdetails": 1,
                    "limit": 1,
                    "countrycodes": "us",
                },
                headers={"User-Agent": "SalesNest-LeadEnrichment/1.0"},
            )
            if resp.status_code != 200:
                return {}
            results = resp.json()
            if not results:
                return {}
            r = results[0]
            addr = r.get("address") or {}
            return {
                "city": addr.get("city") or addr.get("town") or addr.get("village") or "",
                "county": addr.get("county") or "",
                "state": addr.get("state") or "",
                "metro_area": addr.get("city_district") or addr.get("state_district") or "",
                "lat": float(r.get("lat") or 0),
                "lon": float(r.get("lon") or 0),
            }

    def _merge_geo(self, profile: EnrichedPersonProfile, data: dict[str, Any]) -> None:
        if not profile.city:
            profile.city = str(data.get("city") or "")
        if not profile.state:
            profile.state = str(data.get("state") or "")
        profile.county = str(data.get("county") or "")
        profile.metro_area = str(data.get("metro_area") or "") or profile.metro_area
        profile.lat = float(data.get("lat") or 0.0)
        profile.lon = float(data.get("lon") or 0.0)

    async def _enrich_from_fullcontact(self, email: str, phone: str) -> dict[str, Any]:
        if not settings.FULLCONTACT_API_KEY:
            return {}

        payload: dict[str, str] = {}
        if email:
            payload["email"] = email
        elif phone:
            payload["phone"] = phone
        else:
            return {}

        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                "https://api.fullcontact.com/v3/person.enrich",
                json=payload,
                headers={
                    "Authorization": f"Bearer {settings.FULLCONTACT_API_KEY}",
                    "Content-Type": "application/json",
                },
            )
            if resp.status_code == 200:
                return resp.json()
            return {}

    def _merge_fullcontact(self, profile: EnrichedPersonProfile, data: dict[str, Any]) -> None:
        details = data.get("details") or data
        if not isinstance(details, dict):
            return

        if not profile.age_range:
            age = details.get("age") if isinstance(details.get("age"), dict) else {}
            if isinstance(age, dict) and age.get("value") is not None:
                try:
                    profile.age_range = self._age_to_range_from_value(int(age["value"]))
                except (TypeError, ValueError):
                    pass

        profiles = details.get("profiles")
        if isinstance(profiles, dict):
            li = profiles.get("linkedin")
            if isinstance(li, dict) and not profile.linkedin_url:
                profile.linkedin_url = str(li.get("url") or "")
            fb = profiles.get("facebook")
            if isinstance(fb, dict):
                profile.facebook_profile = str(fb.get("url") or "")

        household = details.get("household")
        if isinstance(household, dict):
            children = household.get("childrenPresent")
            if children is True:
                profile.family_size_estimate = "family"
            elif children is False:
                profile.family_size_estimate = "couple"

        interests = data.get("interests") if isinstance(data.get("interests"), list) else []
        for i in interests:
            if not isinstance(i, str):
                continue
            il = i.lower()
            if "auto" in il or "car" in il:
                if "auto_enthusiast" not in profile.lifestyle_signals:
                    profile.lifestyle_signals.append("auto_enthusiast")
            if any(w in il for w in ("outdoor", "sport", "adventure")):
                if "outdoor_enthusiast" not in profile.lifestyle_signals:
                    profile.lifestyle_signals.append("outdoor_enthusiast")

    def _age_to_range(self, birth_year: Optional[int]) -> str:
        if not birth_year:
            return ""
        try:
            age = CURRENT_YEAR - int(birth_year)
        except (TypeError, ValueError):
            return ""
        if age < 18:
            return ""
        if age < 25:
            return "18-24"
        if age < 35:
            return "25-34"
        if age < 45:
            return "35-44"
        if age < 55:
            return "45-54"
        if age < 65:
            return "55-64"
        return "65+"

    def _age_to_range_from_value(self, age: int) -> str:
        return self._age_to_range(CURRENT_YEAR - age)
