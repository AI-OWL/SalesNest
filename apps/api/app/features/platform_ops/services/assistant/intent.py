from __future__ import annotations

from typing import FrozenSet

DOMAINS = frozenset({"clients", "metering", "generation", "engagement", "reliability", "support"})

_KEYWORDS: dict[str, tuple[str, ...]] = {
    "metering": (
        "api",
        "cost",
        "costs",
        "spend",
        "spending",
        "budget",
        "quota",
        "overage",
        "token",
        "metering",
        "anomal",
        "bill",
    ),
    "generation": (
        "generation",
        "generate",
        "job",
        "jobs",
        "module",
        "failed",
        "failure",
        "stalled",
        "queue",
        "worker",
    ),
    "engagement": (
        "engagement",
        "adoption",
        "at risk",
        "at-risk",
        "risk",
        "wau",
        "dau",
        "mau",
        "active user",
        "usage trend",
    ),
    "reliability": (
        "reliability",
        "incident",
        "incidents",
        "degraded",
        "down",
        "error",
        "errors",
        "health",
        "uptime",
        "integration",
    ),
    "support": (
        "support",
        "ticket",
        "tickets",
        "sla",
        "reply",
        "communication",
    ),
    "clients": (
        "client",
        "clients",
        "org",
        "organization",
        "onboarding",
        "dna",
        "Company Information",
        "plan",
        "subscription",
        "team member",
    ),
}


def classify_intent(message: str) -> FrozenSet[str]:
    text = message.lower()
    matched = {domain for domain, words in _KEYWORDS.items() if any(word in text for word in words)}
    if not matched:
        return frozenset({"metering", "generation", "engagement", "reliability", "support"})
    return frozenset(matched)
