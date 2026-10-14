"""Landing voice URLs the browser calls must exist on FastAPI (prod ALB /api/*)."""

import pytest
from fastapi import HTTPException

from app.features.landing.routes import landing_feature_voice, landing_testimonial_voice
from main import app


def _route_paths() -> set[str]:
    return {getattr(route, "path", "") for route in app.routes}


def test_browser_landing_voice_paths_are_mounted():
    paths = _route_paths()
    assert "/api/landing/ae-intro" in paths
    assert "/api/landing/feature-voice/{feature_id}" in paths
    assert "/api/landing/testimonial-voice/{testimonial_id}" in paths
    assert "/api/landing/voice-practice/opening/{persona_id}" in paths
    assert "/api/landing/voice-practice/reply" in paths
    assert "/api/landing/voice-practice/catalog" in paths
    assert "/api/landing/voice-practice/scenarios" in paths
    assert "/api/landing/voice-practice/gate" in paths
    assert "/api/landing/voice-practice/gate/verify" in paths
    assert "/api/landing/voice-practice/analyze" in paths
    assert "/api/v1/voice-leads" in paths
    assert "/api/public/landing/feature-voice/{feature_id}" in paths


@pytest.mark.asyncio
async def test_unknown_landing_voice_ids_404():
    with pytest.raises(HTTPException) as unknown_feature:
        await landing_feature_voice("not-a-feature")
    assert unknown_feature.value.status_code == 404

    with pytest.raises(HTTPException) as unknown_person:
        await landing_testimonial_voice("not-a-person")
    assert unknown_person.value.status_code == 404


def test_condensed_feature_aliases_resolve():
    from app.features.landing.features import get_feature

    assert get_feature("hatch-roleplay")["id"] == "practice-and-coach"
    assert get_feature("score-and-retry")["id"] == "practice-and-coach"
    assert get_feature("hatch-coaching")["id"] == "practice-and-coach"
    assert get_feature("course-generation")["id"] == "courses-from-dna"
    assert get_feature("practice-and-coach")["id"] == "practice-and-coach"
