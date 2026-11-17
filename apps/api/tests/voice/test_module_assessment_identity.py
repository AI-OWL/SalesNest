"""LiveKit / training session metadata must drive prospect identity (not SQLAlchemy MetaData)."""

from __future__ import annotations

from types import SimpleNamespace
from uuid import uuid4

import pytest

from app.features.training.engine import TrainingEngine
from app.features.training.voice_persona_bridge import (
    _apply_prospect_identity_from_session_metadata,
    coerce_training_session_metadata,
    resolve_voice_bundle_for_training_session,
    voice_persona_bundle,
)


def test_coerce_prefers_dto_metadata_dict():
    ts = SimpleNamespace(metadata={"mode": "hatch_module_assessment", "prospect_name": "Taylor"})
    assert coerce_training_session_metadata(ts)["prospect_name"] == "Taylor"


def test_coerce_reads_orm_session_metadata_not_sqlalchemy_metadata():
    """ORM attr is session_metadata; .metadata is SQLAlchemy's registry (not a dict)."""

    class _FakeMeta:
        """Stand-in for sqlalchemy.MetaData — truthy but not a dict."""

        pass

    ts = SimpleNamespace(
        metadata=_FakeMeta(),
        session_metadata={
            "mode": "hatch_module_assessment",
            "prospect_name": "Jordan Lee",
            "prospect_role": "Curious buyer",
            "scenario_title": "Company Information — live voice certification",
        },
    )
    meta = coerce_training_session_metadata(ts)
    assert meta["prospect_name"] == "Jordan Lee"
    assert meta["mode"] == "hatch_module_assessment"


def test_generic_persona_is_not_named_potential_customer():
    persona = TrainingEngine(token=None)._build_generic_persona()
    assert persona["name"] == "Prospect"
    assert "Potential" not in persona["name"]
    pv, _, display = voice_persona_bundle(persona)
    assert display == "Prospect"
    assert pv["name"] == "Prospect"


@pytest.mark.asyncio
async def test_module_assessment_metadata_sets_real_prospect_name():
    ts = SimpleNamespace(
        id=uuid4(),
        user_id=None,
        persona_id=None,
        lead_id=None,
        metadata={
            "mode": "hatch_module_assessment",
            "prospect_name": "Taylor Reed",
            "prospect_role": "Prospective buyer",
            "scenario_title": "Your Role and Impact — live voice certification",
            "module_title": "Your Role and Impact",
            "call_direction": "outbound",
        },
    )
    prep = await resolve_voice_bundle_for_training_session(ts)
    assert prep["ok"] is True
    assert prep["persona_display_name"] == "Taylor Reed"
    assert prep["persona_voice"]["name"] == "Taylor"
    assert "Potential" not in prep["persona_display_name"]
    assert "Potential" not in (prep["persona_voice"].get("backstory") or "")
    backstory = prep["persona_voice"].get("backstory") or ""
    assert "You are Taylor Reed" in backstory
    assert "Prospective buyer" in backstory


def test_apply_identity_overrides_potential_style_display():
    persona_voice = {"name": "Potential", "role": "Decision Maker", "backstory": "old"}
    meta = {
        "mode": "hatch_module_assessment",
        "prospect_name": "Casey",
        "prospect_role": "Prospective customer",
        "scenario_title": "Pitch",
        "module_title": "Your Pitch",
    }
    display = _apply_prospect_identity_from_session_metadata(
        persona_voice, meta, "Potential Customer"
    )
    assert display == "Casey"
    assert persona_voice["name"] == "Casey"
    assert "Potential" not in persona_voice["backstory"]
