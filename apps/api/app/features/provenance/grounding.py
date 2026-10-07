"""Deterministic checks that generated text stays inside the facts it was given."""

from __future__ import annotations

import re

NOT_VERIFIED = "Not verified"

_NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")

# Claims the brief and the visitor must not invent, even as "common knowledge".
_SUBJECTIVE = re.compile(
    r"\b("
    r"commute|minutes away|minute drive|school rating|great schools|highly rated schools|"
    r"safe neighborhood|low crime|family-friendly|up-and-coming"
    r")\b",
    re.IGNORECASE,
)

# Buyer-needs copy must stay on functional use. "age" alone is omitted so a
# sourced roof age in another section is not flagged by this pattern.
_PROTECTED = re.compile(
    r"\b("
    r"elderly|seniors?|retirees?|empty nesters?|young couple|newlyweds|"
    r"family status|marital status|married|single parent|"
    r"disability|disabled|wheelchair|pregnant|"
    r"religion|religious|race|racial|ethnicity|national origin|"
    r"sexual orientation|gender identity|"
    r"kids|children|families with"
    r")\b",
    re.IGNORECASE,
)


def _norm_num(token: str) -> str:
    return token.replace(",", "")


def claim_problems(text: str, fact_values: list[str]) -> list[str]:
    """Numbers and subjective phrases that do not appear in the sourced values."""
    blob = " ".join(value for value in fact_values if value)
    blob_numbers = {_norm_num(match) for match in _NUMBER.findall(blob)}
    blob_lower = blob.lower()
    problems: list[str] = []
    for match in _NUMBER.findall(text or ""):
        if _norm_num(match) not in blob_numbers:
            problems.append(match)
    for match in _SUBJECTIVE.finditer(text or ""):
        if match.group(0).lower() not in blob_lower:
            problems.append(match.group(0))
    return problems


def protected_trait_problems(text: str) -> list[str]:
    return [match.group(0) for match in _PROTECTED.finditer(text or "")]
