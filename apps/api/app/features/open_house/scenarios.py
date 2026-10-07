"""Scenario text stays inside the fixed archetype list and the frozen facts."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Any

from app.features.provenance.grounding import NOT_VERIFIED, claim_problems

from .catalog import ARCHETYPE_LIBRARY, ARCHETYPES, BOUNDARY_NEXT_STEPS, DECLINE_ARCHETYPES
from .errors import OpenHouseError
from .facts import brief_input_facts


@dataclass(frozen=True)
class ScenarioDraft:
    archetype: str
    paired_archetype: str | None
    focus_dimension: str | None
    visitor_goal: str
    surface_concern: str
    hidden_priority: str
    factual_answer_boundaries: list[str]
    acceptable_next_steps: list[str]


def require_archetype(archetype: str) -> str:
    if archetype not in ARCHETYPES:
        raise OpenHouseError(422, "That scenario type is not in the open house library.")
    return archetype


def paired_archetype(primary: str, salt: str) -> str | None:
    """Sometimes fold in a second library archetype. The stored type stays the primary."""
    digest = hashlib.sha256(f"{primary}:{salt}".encode()).hexdigest()
    if int(digest, 16) % 2 == 0:
        return None
    index = ARCHETYPES.index(primary)
    other = ARCHETYPES[(index + 3) % len(ARCHETYPES)]
    return other


def factual_boundaries(rows: list[Any]) -> list[str]:
    lines = []
    seen = set()
    for item in brief_input_facts(rows):
        lines.append(f"{item['field_key']}: {item['field_value']}")
        seen.add(item["field_key"])
    for row in rows:
        if row.field_key in seen:
            continue
        if getattr(row, "visibility", "brief_visible") == "internal_only":
            continue
        lines.append(f"{row.field_key}: {NOT_VERIFIED}")
        seen.add(row.field_key)
    if not lines:
        lines.append(f"property facts: {NOT_VERIFIED}")
    return lines


def _boundary_steps(
    archetype: str, paired: str | None, library_steps: tuple[str, ...]
) -> list[str]:
    if archetype in DECLINE_ARCHETYPES or (paired and paired in DECLINE_ARCHETYPES):
        return list(BOUNDARY_NEXT_STEPS)
    return list(library_steps)


def build_scenario(
    archetype: str,
    rows: list[Any],
    *,
    paired: str | None = None,
    focus_dimension: str | None = None,
    phrasing: dict[str, str] | None = None,
) -> ScenarioDraft:
    archetype = require_archetype(archetype)
    if paired is not None:
        paired = require_archetype(paired)
        if paired == archetype:
            paired = None
    library = ARCHETYPE_LIBRARY[archetype]
    goal = str(library["visitor_goal"])
    surface = str(library["surface_concern"])
    hidden = str(library["hidden_priority"])
    if paired:
        other = ARCHETYPE_LIBRARY[paired]
        surface = f"{surface} Also on their mind: {other['surface_concern']}"
        hidden = f"{hidden} A second thread, still unstated up front: {other['hidden_priority']}"
    if focus_dimension:
        goal = f"{goal} This retry focuses on {focus_dimension.replace('_', ' ')}."
    if phrasing:
        # Model phrasing is kept only when it does not smuggle a new fact.
        sourced = [item["field_value"] for item in brief_input_facts(rows)]
        candidate_goal = str(phrasing.get("visitor_goal") or goal)
        candidate_surface = str(phrasing.get("surface_concern") or surface)
        blob = f"{candidate_goal}\n{candidate_surface}"
        if not claim_problems(blob, sourced):
            goal = candidate_goal
            surface = candidate_surface
    steps = _boundary_steps(archetype, paired, tuple(library["acceptable_next_steps"]))  # type: ignore[arg-type]
    return ScenarioDraft(
        archetype=archetype,
        paired_archetype=paired,
        focus_dimension=focus_dimension,
        visitor_goal=goal,
        surface_concern=surface,
        hidden_priority=hidden,
        factual_answer_boundaries=factual_boundaries(rows),
        acceptable_next_steps=steps,
    )
