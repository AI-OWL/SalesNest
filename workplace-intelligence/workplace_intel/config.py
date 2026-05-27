"""Environment configuration for ai-orchestrator."""

from __future__ import annotations

import os
import re


def _first_env(*keys: str) -> str:
    for key in keys:
        value = (os.environ.get(key) or "").strip()
        if value:
            return value
    return ""


def salesnest_api_url() -> str:
    """Core SaaS API base URL (Docker: http://core-backend:8000)."""
    return (
        _first_env("CORE_BACKEND_URL", "SALESNEST_API_URL", "API_URL")
        or "https://api.salesnest.org"
    ).rstrip("/")


def workplace_service_token() -> str:
    return _first_env(
        "SALESNEST_WORKPLACE_SERVICE_TOKEN",
        "WORKPLACE_INTERNAL_SERVICE_TOKEN",
    )


def openai_api_key() -> str:
    return _first_env("OPENAI_API_KEY")


def database_url() -> str:
    """Postgres URI for LangGraph AsyncPostgresSaver checkpoints."""
    url = _first_env("INTELLIGENCE_DB_URI", "DATABASE_URL", "DIRECT_URL")
    if not url:
        raise RuntimeError(
            "INTELLIGENCE_DB_URI (or DATABASE_URL) is required for LangGraph checkpointing"
        )
    return url


def intelligence_sqs_queue_url() -> str:
    raw = _first_env("WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL")
    # Strip accidental markdown link paste: [url](url) -> url
    match = re.search(r"https?://[^\s\])]+", raw)
    return match.group(0) if match else raw


def aws_region() -> str:
    return _first_env("AWS_REGION") or "us-east-1"


def sqs_visibility_timeout() -> int:
    return int(os.environ.get("WORKPLACE_INTELLIGENCE_VISIBILITY_TIMEOUT_SECONDS", "600"))
