"""What went wrong when we blocked LLM output.

A layman can read `field` + `message` and know which check failed.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Optional


@dataclass(frozen=True)
class CheckFailure:
    """One failed rule."""

    field: str
    message: str
    got: Any = None


class GuardrailFailure(ValueError):
    """Raised when generated content must not ship to a learner or renderer."""

    def __init__(self, kind: str, failures: list[CheckFailure], *, raw: Optional[Any] = None):
        self.kind = kind
        self.failures = list(failures)
        self.raw = raw
        lines = "; ".join(f"{f.field}: {f.message}" for f in failures) or "unknown"
        super().__init__(f"{kind} failed pre-delivery checks ({len(failures)}): {lines}")

    def as_retry_hint(self) -> str:
        """Plain English the LLM can use on a retry."""
        bullets = "\n".join(f"- {f.field}: {f.message}" for f in self.failures)
        return f"Your previous JSON failed quality checks:\n{bullets}\nFix every item and return JSON again."


def fail(kind: str, *failures: CheckFailure, raw: Any = None) -> None:
    raise GuardrailFailure(kind, list(failures), raw=raw)


def collect(*groups: list[CheckFailure]) -> list[CheckFailure]:
    out: list[CheckFailure] = []
    for g in groups:
        out.extend(g)
    return out
