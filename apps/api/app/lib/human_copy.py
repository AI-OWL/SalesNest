"""Plain language helpers for UI and LLM output shown to reps and admins."""

from __future__ import annotations

import re
from typing import Any, Iterable, List, Mapping, Optional

_HYPHEN_BETWEEN_WORDS = re.compile(r"(?<=\w)-(?=\w)")
_MULTI_SPACE = re.compile(r"\s+")
# Keep digit ranges like 1–5 / 200-800; strip decorative dash punctuation elsewhere.
_DIGIT_RANGE = re.compile(r"(?<=\d)\s*[–—-]\s*(?=\d)")


def strip_dash_punctuation(text: str) -> str:
    """
    Remove em/en dashes and spaced hyphens used as clause punctuation.
    Prefer periods. Preserves numeric ranges (rewritten with ' to ').
    """
    s = text or ""
    s = _DIGIT_RANGE.sub(" to ", s)
    s = s.replace(" — ", ". ").replace(" – ", ". ").replace(" - ", ". ")
    s = s.replace("—", ". ").replace("–", ". ")
    s = re.sub(r"\.\s*\.", ".", s)
    return _MULTI_SPACE.sub(" ", s).strip()


def humanize_course_label(text: Optional[str]) -> str:
    """Course, module, and lesson titles shown in Library and Hatch."""
    return humanize_display_text(text) or ""


def humanize_multiline_text(text: Optional[str]) -> str:
    """Apply display humanization line by line (wizard briefs, pasted notes)."""
    if not text:
        return ""
    return "\n".join(humanize_display_text(line) or "" for line in str(text).split("\n"))


def sanitize_library_course_start_inputs(
    *,
    pasted_text: str = "",
    wizard_brief: str = "",
    user_course_title: str = "",
    outcome: str = "",
    audience_type: str = "",
    team: str = "",
    expectations: str = "",
    extract_goals: Optional[List[str]] = None,
    audience: Optional[List[str]] = None,
) -> dict[str, Any]:
    """Strip dash punctuation from wizard / job-start text before outline generation."""
    return {
        "pasted_text": humanize_multiline_text(pasted_text),
        "wizard_brief": humanize_multiline_text(wizard_brief),
        "user_course_title": humanize_course_label(user_course_title),
        "outcome": humanize_course_label(outcome),
        "audience_type": humanize_course_label(audience_type),
        "team": humanize_course_label(team),
        "expectations": humanize_course_label(expectations),
        "extract_goals": humanize_display_list(extract_goals or []),
        "audience": humanize_display_list(audience or []),
    }


def humanize_generated_payload(payload: Any) -> Any:
    """Sanitize LLM JSON before persisting to Hatch (titles, body copy, quiz text)."""
    return humanize_nested_strings(payload)


_SLASH_COMPOUND = re.compile(r"(\w)/(\w)")
_GLUED_CAMEL = re.compile(r"([a-z])([A-Z])")
_GLUED_SENTENCE = re.compile(r"([.!?])([A-Za-z])")
_UNDERSCORE = re.compile(r"_+")


def humanize_display_text(text: Optional[str]) -> Optional[str]:
    """Replace word hyphens / dash punctuation and tighten whitespace for on-screen copy."""
    if text is None:
        return None
    cleaned = str(text).strip()
    if not cleaned:
        return cleaned
    cleaned = strip_dash_punctuation(cleaned)
    cleaned = _UNDERSCORE.sub(" ", cleaned)
    cleaned = _SLASH_COMPOUND.sub(r"\1 / \2", cleaned)
    cleaned = _HYPHEN_BETWEEN_WORDS.sub(" ", cleaned)
    cleaned = _GLUED_CAMEL.sub(r"\1 \2", cleaned)
    cleaned = _GLUED_SENTENCE.sub(r"\1 \2", cleaned)
    cleaned = _MULTI_SPACE.sub(" ", cleaned)
    return cleaned.strip()


def humanize_display_list(items: Optional[Iterable[Any]]) -> List[str]:
    if not items:
        return []
    out: List[str] = []
    for item in items:
        if item is None:
            continue
        text = humanize_display_text(str(item))
        if text:
            out.append(text)
    return out


# Identifiers and enums the frontend switches on ("core_knowledge", "best_response", file
# names); rewriting underscores/hyphens in these breaks rendering and grading.
_MACHINE_KEYS = frozenset(
    {
        "id",
        "type",
        "kind",
        "format",
        "version",
        "lessonKey",
        "keyPointId",
        "assetId",
        "model",
        "images",
        "block_type",
    }
)


def humanize_nested_strings(value: Any, *, depth: int = 0, key: str = "") -> Any:
    """Recursively humanize string leaves in generated JSON payloads (machine keys untouched)."""
    if depth > 12 or key in _MACHINE_KEYS:
        return value
    if isinstance(value, str):
        return humanize_display_text(value) or ""
    if isinstance(value, list):
        return [humanize_nested_strings(v, depth=depth + 1, key=key) for v in value]
    if isinstance(value, dict):
        return {k: humanize_nested_strings(v, depth=depth + 1, key=k) for k, v in value.items()}
    return value


def humanize_scoring_payload(result: Mapping[str, Any]) -> dict[str, Any]:
    """Normalize coach facing strings from transcript scoring."""
    out = dict(result)
    for key in ("strengths", "improvements", "next_steps"):
        if key in out:
            out[key] = humanize_display_list(out.get(key))

    coaching = out.get("user_turn_coaching")
    if isinstance(coaching, list):
        cleaned_rows: list[dict[str, str]] = []
        for row in coaching:
            if not isinstance(row, dict):
                continue
            cleaned_rows.append(
                {
                    **row,
                    "user_said": humanize_display_text(str(row.get("user_said", ""))) or "",
                    "what_was_wrong": humanize_display_text(
                        str(row.get("what_was_wrong", row.get("issue", "")))
                    )
                    or "",
                    "better_approach": humanize_display_text(
                        str(row.get("better_approach", row.get("coaching", "")))
                    )
                    or "",
                }
            )
        metrics = dict(out.get("metrics") or {})
        metrics["user_turn_coaching"] = cleaned_rows
        out["metrics"] = metrics
        out["user_turn_coaching"] = cleaned_rows

    objections = out.get("objections")
    if isinstance(objections, dict):
        details = objections.get("details")
        if isinstance(details, list):
            new_details = []
            for item in details:
                if not isinstance(item, dict):
                    continue
                new_details.append(
                    {
                        **item,
                        "objection": humanize_display_text(str(item.get("objection", ""))) or "",
                        "rep_response": humanize_display_text(str(item.get("rep_response", "")))
                        or "",
                        "better_response": humanize_display_text(
                            str(item.get("better_response", ""))
                        ),
                    }
                )
            try:
                from app.features.scoring.normalization import normalize_objections

                out["objections"] = normalize_objections({**objections, "details": new_details})
            except Exception:
                out["objections"] = {**objections, "details": new_details}

    return out
