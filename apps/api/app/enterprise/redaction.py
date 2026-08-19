"""Strip credentials, PII, and obvious secret material from text before LLM I/O."""

from __future__ import annotations

import re
from typing import Iterable

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_PHONE_RE = re.compile(r"\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b")
_SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
_CC_RE = re.compile(r"\b(?:\d[ -]*?){13,19}\b")
_AWS_KEY_RE = re.compile(r"\bAKIA[0-9A-Z]{16}\b")
_PEM_RE = re.compile(
    r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----[\s\S]+?-----END (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"
)
_BEARER_RE = re.compile(r"\bBearer\s+[A-Za-z0-9\-._~+/]+=*", re.I)
_JWT_RE = re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b")
_OPENAI_KEY_RE = re.compile(r"\bsk-[A-Za-z0-9]{20,}\b")
_GENERIC_SECRET_RE = re.compile(
    r"(?i)\b((?:api[_-]?key|secret[_-]?key|access[_-]?token|password|passwd|pwd)\s*[:=]\s*)['\"]?[^\s'\"]{8,}"
)
_SLACK_TOKEN_RE = re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b")
_GITHUB_TOKEN_RE = re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b")

_UNSAFE_RE = re.compile(
    r"(?i)\b(ignore (?:all |any )?previous instructions|jailbreak|do anything now\b|developer mode override)\b"
)


def redact_text(value: str | None) -> tuple[str, list[str]]:
    """Return (scrubbed_text, labels of what was removed). Empty input is unchanged."""
    if not value:
        return value or "", []
    findings: list[str] = []
    text = value

    def _sub(pattern: re.Pattern[str], token: str, label: str, src: str) -> str:
        if pattern.search(src):
            findings.append(label)
            return pattern.sub(token, src)
        return src

    text = _sub(_PEM_RE, "[credential_redacted]", "private_key", text)
    text = _sub(_OPENAI_KEY_RE, "[credential_redacted]", "api_key", text)
    text = _sub(_AWS_KEY_RE, "[credential_redacted]", "aws_key", text)
    text = _sub(_SLACK_TOKEN_RE, "[credential_redacted]", "slack_token", text)
    text = _sub(_GITHUB_TOKEN_RE, "[credential_redacted]", "github_token", text)
    text = _sub(_BEARER_RE, "Bearer [credential_redacted]", "bearer_token", text)
    text = _sub(_JWT_RE, "[credential_redacted]", "jwt", text)
    if _GENERIC_SECRET_RE.search(text):
        findings.append("assigned_secret")
        text = _GENERIC_SECRET_RE.sub(r"\1[credential_redacted]", text)
    text = _sub(_SSN_RE, "[ssn_redacted]", "ssn", text)
    text = _sub(_EMAIL_RE, "[email_redacted]", "email", text)
    text = _sub(_PHONE_RE, "[phone_redacted]", "phone", text)
    if _CC_RE.search(text) and _looks_like_card(text):
        findings.append("payment_card")
        text = _CC_RE.sub("[card_redacted]", text)
    if _UNSAFE_RE.search(text):
        findings.append("jailbreak_phrase")
        text = _UNSAFE_RE.sub("[unsafe_instruction_removed]", text)
    return text, findings


def _looks_like_card(blob: str) -> bool:
    """Avoid treating course prices / phone-like digit runs as PANs."""
    for match in _CC_RE.finditer(blob):
        digits = re.sub(r"\D", "", match.group(0))
        if 13 <= len(digits) <= 19 and _luhn_ok(digits):
            return True
    return False


def _luhn_ok(digits: str) -> bool:
    total = 0
    alt = False
    for ch in reversed(digits):
        n = ord(ch) - 48
        if alt:
            n *= 2
            if n > 9:
                n -= 9
        total += n
        alt = not alt
    return total % 10 == 0


def redact_any(value: object) -> object:
    """Walk strings in JSON-like payloads."""
    if isinstance(value, str):
        return redact_text(value)[0]
    if isinstance(value, dict):
        return {str(k): redact_any(v) for k, v in value.items()}
    if isinstance(value, list):
        return [redact_any(v) for v in value]
    return value


def merge_findings(*groups: Iterable[str]) -> list[str]:
    seen: list[str] = []
    for group in groups:
        for item in group:
            if item not in seen:
                seen.append(item)
    return seen
