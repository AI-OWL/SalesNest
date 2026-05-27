"""Provider registry, OAuth settings, agent context-pack builder."""

from .context_pack import build_agent_context_pack
from .providers import (
    PROVIDER_SPECS,
    WorkplaceProviderSpec,
    get_provider_spec,
    is_provider_configured,
    list_provider_ids,
    oauth_redirect_uri,
)
from .settings import WorkplaceOAuthSettings, get_oauth_settings

__all__ = [
    "PROVIDER_SPECS",
    "WorkplaceOAuthSettings",
    "WorkplaceProviderSpec",
    "build_agent_context_pack",
    "get_oauth_settings",
    "get_provider_spec",
    "is_provider_configured",
    "list_provider_ids",
    "oauth_redirect_uri",
]
