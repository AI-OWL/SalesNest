"""
Workplace Phase 1 — connectors, redaction, context-pack.

Repo: workplace-data  →  future: salesnest-workplace-data
"""

from .core import (
    PROVIDER_SPECS,
    WorkplaceProviderSpec,
    build_agent_context_pack,
    get_provider_spec,
    is_provider_configured,
    list_provider_ids,
    oauth_redirect_uri,
)
from .redaction import redact_text

__all__ = [
    "PROVIDER_SPECS",
    "WorkplaceProviderSpec",
    "build_agent_context_pack",
    "get_provider_spec",
    "is_provider_configured",
    "list_provider_ids",
    "oauth_redirect_uri",
    "redact_text",
]
