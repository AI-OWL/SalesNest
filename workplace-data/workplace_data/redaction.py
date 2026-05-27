"""Text redaction helpers for workplace ingestion."""

from __future__ import annotations

import re

_CARD_RE = re.compile(r"\b(?:\d[ -]*?){13,19}\b")
_SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
_EMAIL_RE = re.compile(r"\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b")


def redact_text(value: str, *, max_len: int = 32000) -> str:
    text = (value or "").strip()
    if not text:
        return ""
    text = _CARD_RE.sub("[REDACTED_CARD]", text)
    text = _SSN_RE.sub("[REDACTED_SSN]", text)

    def _mask_email(m: re.Match[str]) -> str:
        local = m.group(1)
        domain = m.group(2)
        if len(local) <= 2:
            masked = "*" * len(local)
        else:
            masked = local[0] + ("*" * max(1, len(local) - 2)) + local[-1]
        return f"{masked}@{domain}"

    text = _EMAIL_RE.sub(_mask_email, text)
    if len(text) > max_len:
        text = text[: max_len - 1] + "…"
    return text

