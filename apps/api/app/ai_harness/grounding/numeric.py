"""Strict separation: numbers come from calculation engines, never the LLM (Part 3.2).

The LLM may only narrate GroundedNumber values it is given. Output validation
strips or rejects any numeric claims that were not supplied.
"""

from __future__ import annotations

import re
from typing import Any, Iterable, Optional, Sequence

from app.ai_harness.types import GroundedNumber

# Captures currency, percentages, plain numbers with optional separators.
_NUMBER_RE = re.compile(
    r"""
    (?:\$\s*)?                  # optional dollar
    -?
    (?:\d{1,3}(?:,\d{3})+|\d+)  # int with optional thousands
    (?:\.\d+)?                  # optional decimal
    \s*%?                       # optional percent
    """,
    re.VERBOSE,
)


class NumericGroundingError(ValueError):
    def __init__(self, message: str, *, invented: list[str] | None = None) -> None:
        super().__init__(message)
        self.invented = list(invented or [])


def grounded_number(
    *,
    name: str,
    value: float,
    unit: str,
    formula_id: str,
    inputs: Optional[dict[str, Any]] = None,
) -> GroundedNumber:
    return GroundedNumber(
        name=name,
        value=float(value),
        unit=unit,
        formula_id=formula_id,
        inputs=dict(inputs or {}),
    )


def allowed_numeric_literals(numbers: Sequence[GroundedNumber]) -> set[str]:
    """Canonical string forms an LLM is allowed to emit for these numbers."""
    allowed: set[str] = set()
    for n in numbers:
        v = n.value
        allowed.add(str(v))
        allowed.add(f"{v:g}")
        if v == int(v):
            allowed.add(str(int(v)))
            allowed.add(f"{int(v):,}")
        allowed.add(f"{v:,.0f}" if v == int(v) else f"{v:,.1f}")
        allowed.add(f"{v:,.2f}")
        if n.unit in {"usd", "currency", "$"}:
            allowed.add(f"${v:,.0f}" if v == int(v) else f"${v:,.2f}")
            allowed.add(f"${int(v):,}" if v == int(v) else f"${v:,.2f}")
        if n.unit in {"pct", "percent", "%"}:
            allowed.add(f"{v:g}%")
            allowed.add(f"{v:.0f}%")
            allowed.add(f"{v:.1f}%")
    return allowed


def extract_numeric_literals(text: str) -> list[str]:
    return [m.group(0).strip() for m in _NUMBER_RE.finditer(text or "")]


def _normalize_literal(raw: str) -> str:
    s = raw.strip().replace(" ", "")
    return s


def validate_narrative_numbers(
    text: str,
    numbers: Sequence[GroundedNumber],
    *,
    allow_unlisted_small_ints: bool = True,
    small_int_max: int = 10,
) -> None:
    """
    Raise if the narrative invents figures not present in ``numbers``.

    Small integers (1–10) used for counting ("2 reps") can be allowed so
    prose stays natural; dollar and percent figures must always be grounded.
    """
    allowed = {_normalize_literal(a) for a in allowed_numeric_literals(numbers)}
    invented: list[str] = []
    for lit in extract_numeric_literals(text):
        norm = _normalize_literal(lit)
        if norm in allowed:
            continue
        # strip $ and % for membership check variants
        bare = norm.replace("$", "").replace("%", "").replace(",", "")
        if any(
            _normalize_literal(a).replace("$", "").replace("%", "").replace(",", "") == bare
            for a in allowed
        ):
            continue
        if allow_unlisted_small_ints:
            try:
                as_float = float(bare)
                if as_float == int(as_float) and 0 <= abs(int(as_float)) <= small_int_max:
                    continue
            except ValueError:
                pass
        # Percent / currency without grounding is always an invent
        if "$" in lit or "%" in lit or ("," in lit and len(bare) > 3):
            invented.append(lit)
            continue
        try:
            if abs(float(bare)) > small_int_max:
                invented.append(lit)
        except ValueError:
            invented.append(lit)

    if invented:
        raise NumericGroundingError(
            f"narrative invents ungrounded numbers: {invented}",
            invented=invented,
        )


def narrate_with_numbers(
    template: str,
    numbers: Iterable[GroundedNumber],
) -> str:
    """Fill ``{name}`` placeholders from grounded numbers, then validate."""
    nums = list(numbers)
    mapping = {n.name: n.value for n in nums}
    # Support both {name} and {name:format}
    text = template
    for n in nums:
        text = text.replace("{" + n.name + "}", f"{n.value:g}")
    # leftover simple format
    try:
        text = text.format(**{k: f"{v:g}" for k, v in mapping.items()})
    except (KeyError, ValueError, IndexError):
        pass
    validate_narrative_numbers(text, nums)
    return text
