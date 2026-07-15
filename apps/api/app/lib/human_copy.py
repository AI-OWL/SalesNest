"""Plain language helpers for UI and LLM output shown to reps and admins."""

from __future__ import annotations

import re
from typing import Any, Iterable, List, Mapping, Optional

_HYPHEN_BETWEEN_WORDS = re.compile(r"(?<=\w)-(?=\w)")
_MULTI_SPACE = re.compile(r"\s+")


def humanize_display_text(text: Optional[str]) -> Optional[str]:
    """Replace word hyphens with spaces and tighten whitespace for on screen copy."""
    if text is None:
        return None
    cleaned = str(text).strip()
    if not cleaned:
        return cleaned
    cleaned = _HYPHEN_BETWEEN_WORDS.sub(" ", cleaned)
    cleaned = _MULTI_SPACE.sub(" ", cleaned)
    return cleaned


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
            out["objections"] = {**objections, "details": new_details}

    return out
