"""Attach frustration engine to a ConversationSession (SalesNest training compat WS)."""

from __future__ import annotations

import asyncio
import json
import re
from typing import TYPE_CHECKING, Any, Dict, Optional

import structlog
from training_hub.data.real_estate_scenarios import get_scenario_by_id

from app.voice.frustration.engine import FrustrationEngine
from app.voice.frustration.models import FrustrationEvent, FrustrationLevel, RecoveryEvent
from app.voice.training_call_case import frustration_initial_adjustment, normalize_training_case

if TYPE_CHECKING:
    from app.voice.core.session import ConversationSession

log = structlog.get_logger(__name__)


def _scenario_objections_from_predefined(sc) -> list[str]:
    if not sc:
        return []
    return [o.objection_text for o in getattr(sc, "objections", []) or []]


def attach_frustration_engine(
    session: "ConversationSession",
    *,
    session_metadata: Optional[Dict[str, Any]] = None,
) -> None:
    """
    Add `_frustration_engine` to session when `_compat_training_ws` is set.
    Uses predefined scenario config when metadata contains scenario_id.
    """
    if not getattr(session, "_compat_training_ws", False):
        return

    meta = session_metadata or {}
    scenario_id = meta.get("scenario_id")
    sc = get_scenario_by_id(str(scenario_id)) if scenario_id else None

    objections = _scenario_objections_from_predefined(sc)
    initial = 0.0
    max_score = 100.0
    hair_topics: list[str] = []
    persona_notes = ""

    fc = getattr(sc, "frustration_config", None) if sc else None
    primary_trigger: Optional[str] = None
    slow_burn = True
    recoverable = True
    if fc is not None:
        initial = float(getattr(fc, "initial_score", 0.0) or 0.0)
        max_score = float(getattr(fc, "max_score", 100.0) or 100.0)
        hair_topics = list(getattr(fc, "hair_trigger_topics", None) or [])
        persona_notes = str(getattr(fc, "frustration_persona_notes", "") or "")
        primary_trigger = getattr(fc, "primary_trigger", None)
        slow_burn = bool(getattr(fc, "slow_burn", True))
        recoverable = bool(getattr(fc, "recoverable", True))
    elif sc is not None:
        ep = getattr(sc, "emotional_profile", None)
        if ep is not None:
            try:
                initial = float(getattr(ep, "anxiety_level", 0.0) or 0.0) * 15.0
            except (TypeError, ValueError):
                initial = 0.0

    tcase = normalize_training_case(meta.get("training_case"))
    initial = frustration_initial_adjustment(tcase, initial, max_score)

    display_name = str(session.persona.get("name") or "Prospect")

    def on_level_change(old: FrustrationLevel, new: FrustrationLevel, event: Any) -> None:
        trigger: Optional[str] = None
        if isinstance(event, FrustrationEvent):
            trigger = event.trigger.value
        elif isinstance(event, RecoveryEvent):
            trigger = f"recovery:{event.action.value}"
        direction = "up" if new.value > old.value else "down" if new.value < old.value else "stable"

        async def _send() -> None:
            try:
                await session.ws.send_json(
                    {
                        "type": "frustration_update",
                        "level": new.name.lower(),
                        "level_value": new.value,
                        "score": round(min(engine.state.score, max_score), 1),
                        "direction": direction,
                        "trigger": trigger,
                    }
                )
            except Exception as exc:
                log.warning("frustration.ws_send_failed", error=str(exc))

        try:
            asyncio.get_running_loop().create_task(_send())
        except RuntimeError:
            pass

    engine = FrustrationEngine(
        scenario_objections=objections,
        initial_frustration_score=initial,
        persona_name=display_name,
        max_score=max_score,
        hair_trigger_topics=hair_topics,
        primary_trigger=primary_trigger,
        slow_burn=slow_burn,
        recoverable=recoverable,
        frustration_persona_notes=persona_notes,
        on_level_change=on_level_change,
    )
    session._frustration_engine = engine  # type: ignore[attr-defined]
    session._frustration_voice_baseline = json.loads(json.dumps(session.voice_params))  # type: ignore[attr-defined]
    log.info(
        "frustration.attached",
        session_id=session.session_id,
        scenario_id=scenario_id,
        initial_score=initial,
    )


def persona_first_name_used(persona_display_name: str, user_text: str) -> bool:
    first = (persona_display_name or "").strip().split()[0:1]
    if not first:
        return False
    token = re.escape(first[0].lower())
    return bool(re.search(rf"\b{token}\b", user_text.lower()))
