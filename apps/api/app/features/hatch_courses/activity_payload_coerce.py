"""Normalize LLM / legacy activity payloads to frontend-expected shapes."""

from __future__ import annotations

import copy
from typing import Any, Dict, List


def _as_list(value: Any) -> List[Any]:
    return value if isinstance(value, list) else []


def _as_dict(value: Any) -> Dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _boolish(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value != 0
    if isinstance(value, str):
        return value.strip().lower() in ("true", "1", "yes", "strong", "right", "correct")
    return False


def _coerce_pitch_judge(payload: Dict[str, Any]) -> Dict[str, Any]:
    raw = payload.get("pitches")
    if not isinstance(raw, list):
        raw = payload.get("items") or payload.get("cards") or payload.get("examples") or []
    out: List[Dict[str, Any]] = []
    for item in _as_list(raw):
        if isinstance(item, str) and item.strip():
            out.append({"text": item.strip(), "isStrong": False})
            continue
        row = _as_dict(item)
        text = (
            row.get("text")
            or row.get("quote")
            or row.get("pitch")
            or row.get("content")
            or row.get("body")
            or ""
        )
        text = str(text).strip()
        if not text:
            continue
        is_strong = row.get("isStrong")
        if is_strong is None:
            is_strong = row.get("is_strong", row.get("strong", row.get("correct")))
        out.append(
            {
                "text": text,
                "isStrong": _boolish(is_strong),
                **({"feedback": str(row["feedback"]).strip()} if row.get("feedback") else {}),
                **({"tag": str(row["tag"]).strip()} if row.get("tag") else {}),
                **({"verdict": str(row["verdict"]).strip()} if row.get("verdict") else {}),
            }
        )
    if out:
        return {**payload, "pitches": out}
    return payload


def _prompt_line(value: Any) -> str:
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, dict):
        return str(
            value.get("prompt")
            or value.get("text")
            or value.get("question")
            or value.get("body")
            or ""
        ).strip()
    return str(value).strip() if value is not None else ""


def _coerce_so_what(payload: Dict[str, Any]) -> Dict[str, Any]:
    prompts = payload.get("soWhatPrompts")
    if not isinstance(prompts, list):
        prompts = payload.get("prompts") or payload.get("questions") or payload.get("ladder") or []
    prompts = [_prompt_line(p) for p in _as_list(prompts) if _prompt_line(p)]
    feature = str(
        payload.get("featurePrompt")
        or payload.get("feature_prompt")
        or payload.get("prompt")
        or payload.get("instruction")
        or payload.get("opening")
        or ""
    ).strip()
    out = dict(payload)
    if feature:
        out["featurePrompt"] = feature
    if prompts:
        while len(prompts) < 3:
            prompts.append("So what does that mean for the buyer?")
        out["soWhatPrompts"] = prompts[:3]
    return out


def _coerce_rounds_activity(
    payload: Dict[str, Any], *, rounds_key: str = "rounds"
) -> Dict[str, Any]:
    rounds = payload.get(rounds_key)
    if not isinstance(rounds, list):
        rounds = payload.get("items") or payload.get("scenarios") or []
    if isinstance(rounds, list) and rounds:
        return {**payload, rounds_key: rounds}
    return payload


def _coerce_scenarios(payload: Dict[str, Any]) -> Dict[str, Any]:
    scenarios = payload.get("scenarios")
    if not isinstance(scenarios, list):
        scenarios = payload.get("items") or payload.get("rounds") or []
    if isinstance(scenarios, list) and scenarios:
        return {**payload, "scenarios": scenarios}
    return payload


def _coerce_signal_decoder(payload: Dict[str, Any]) -> Dict[str, Any]:
    signals = payload.get("signals")
    meanings = payload.get("meanings")
    pairs = payload.get("pairs")
    out = dict(payload)
    if not isinstance(signals, list):
        signals = payload.get("items") or payload.get("statements") or []
    if not isinstance(meanings, list):
        meanings = payload.get("decoded") or payload.get("intents") or []
    signals = (
        [str(s).strip() for s in signals if str(s).strip()] if isinstance(signals, list) else []
    )
    meanings = (
        [str(m).strip() for m in meanings if str(m).strip()] if isinstance(meanings, list) else []
    )
    if signals:
        out["signals"] = signals
    if meanings:
        out["meanings"] = meanings
    if isinstance(pairs, list) and pairs:
        out["pairs"] = pairs
    elif signals and meanings:
        # Derive pairs by index when the LLM returned parallel arrays without explicit pairing
        out["pairs"] = [
            {"signal": s, "meaning": meanings[i] if i < len(meanings) else ""}
            for i, s in enumerate(signals)
        ]
    return out


def _coerce_iceberg_dig(payload: Dict[str, Any]) -> Dict[str, Any]:
    out = _coerce_rounds_activity(payload)
    surface = str(
        payload.get("initialSurface")
        or payload.get("surface")
        or payload.get("surfaceText")
        or payload.get("opening")
        or ""
    ).strip()
    if surface:
        out["initialSurface"] = surface
    return out


def _coerce_call_kill(payload: Dict[str, Any]) -> Dict[str, Any]:
    script = payload.get("script")
    if not isinstance(script, list):
        script = payload.get("steps") or payload.get("rounds") or []
    if isinstance(script, list) and script:
        return {**payload, "script": script}
    return payload


def _coerce_objection_autopsy(payload: Dict[str, Any]) -> Dict[str, Any]:
    transcript = payload.get("transcript")
    if not isinstance(transcript, list):
        transcript = payload.get("lines") or payload.get("messages") or []
    out = dict(payload)
    if isinstance(transcript, list) and transcript:
        out["transcript"] = transcript
    return out


def _coerce_qualification_funnel(payload: Dict[str, Any]) -> Dict[str, Any]:
    prospects = payload.get("prospects")
    if not isinstance(prospects, list):
        prospects = payload.get("items") or payload.get("cards") or []
    if isinstance(prospects, list) and prospects:
        return {**payload, "prospects": prospects}
    return payload


def _coerce_linkedin_autopsy(payload: Dict[str, Any]) -> Dict[str, Any]:
    sections = payload.get("profileSections")
    if not isinstance(sections, list):
        sections = payload.get("sections") or payload.get("items") or []
    out = dict(payload)
    if isinstance(sections, list) and sections:
        out["profileSections"] = sections
    return out


def _coerce_wire_tap(payload: Dict[str, Any]) -> Dict[str, Any]:
    lines = payload.get("lines")
    signals = payload.get("signals")
    out = dict(payload)
    if not isinstance(lines, list):
        alt = payload.get("transcript") or payload.get("script") or []
        if isinstance(alt, list):
            out["lines"] = alt
    if not isinstance(signals, list):
        alt = payload.get("items") or []
        if isinstance(alt, list):
            out["signals"] = alt
    return out


_COERCERS = {
    "activity_pitch_judge": _coerce_pitch_judge,
    "activity_so_what": _coerce_so_what,
    "activity_personality_jukebox": lambda p: _coerce_rounds_activity(p),
    "activity_iceberg_dig": _coerce_iceberg_dig,
    "activity_conversation_mix": lambda p: _coerce_rounds_activity(p),
    "activity_push_or_pause": _coerce_scenarios,
    "activity_signal_decoder": _coerce_signal_decoder,
    "activity_call_kill": _coerce_call_kill,
    "activity_objection_autopsy": _coerce_objection_autopsy,
    "activity_qualification_funnel": _coerce_qualification_funnel,
    "activity_linkedin_autopsy": _coerce_linkedin_autopsy,
    "activity_wire_tap": _coerce_wire_tap,
}


def unwrap_activity_payload(block_type: str, payload: Any) -> Dict[str, Any]:
    """Unwrap common nesting before coercion."""
    if isinstance(payload, list):
        if block_type == "activity_pitch_judge":
            return {"pitches": payload}
        if block_type.startswith("activity_"):
            return {"rounds": payload}
        return {}

    if not isinstance(payload, dict):
        return {}

    result = copy.deepcopy(payload)
    if block_type in result and isinstance(result[block_type], dict):
        inner = result[block_type]
        if len(result) == 1:
            result = inner

    for key in ("payload", "content", "data", "screen"):
        wrapped = result.get(key)
        if isinstance(wrapped, dict):
            if len(result) == 1 or any(
                k in wrapped
                for k in (
                    "pitches",
                    "rounds",
                    "scenarios",
                    "script",
                    "transcript",
                    "signals",
                    "featurePrompt",
                    "soWhatPrompts",
                    "prompts",
                    "questions",
                )
            ):
                result = wrapped
                break

    return result


def coerce_activity_payload(block_type: str, payload: Any) -> Dict[str, Any]:
    """Return a payload shaped for the learner UI."""
    if not block_type.startswith("activity_"):
        return _as_dict(payload)

    unwrapped = unwrap_activity_payload(block_type, payload)
    if not unwrapped:
        return {}

    # Legacy pedagogy guided_practice copy — cannot map reliably; leave for regen.
    if (
        "learningContentItems" in unwrapped
        and "pitches" not in unwrapped
        and "rounds" not in unwrapped
    ):
        return {}

    coerce = _COERCERS.get(block_type)
    if coerce:
        return coerce(unwrapped)
    return unwrapped
