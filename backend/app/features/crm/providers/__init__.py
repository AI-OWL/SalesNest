"""
CRM Provider Registry

Factory pattern for creating provider instances.
"""

from typing import Dict, List, Optional, Type

from .base import CRMProvider, CRMProviderInfo
from .followupboss import FollowUpBossProvider
from .hubspot import HubSpotProvider
from .salesforce import SalesforceProvider

# Provider registry mapping provider IDs to classes
_PROVIDERS: Dict[str, Type[CRMProvider]] = {
    "hubspot": HubSpotProvider,
    "salesforce": SalesforceProvider,
    "followupboss": FollowUpBossProvider,
}


def get_provider(provider_id: str) -> Optional[CRMProvider]:
    """
    Get a CRM provider instance by ID.

    Args:
        provider_id: The provider identifier (e.g., 'hubspot', 'salesforce')

    Returns:
        CRMProvider instance or None if not found
    """
    provider_class = _PROVIDERS.get(provider_id)
    if provider_class:
        return provider_class()
    return None


def list_providers() -> List[CRMProviderInfo]:
    """
    List all available providers with metadata.

    Returns:
        List of provider info objects
    """
    providers = []
    for provider_id, provider_class in _PROVIDERS.items():
        instance = provider_class()
        providers.append(
            CRMProviderInfo(
                id=provider_id,
                name=instance.name,
                auth_type=instance.auth_type,
                description=instance.description,
                logo_url=instance.logo_url,
            )
        )
    return providers


def get_provider_ids() -> List[str]:
    """Get list of all provider IDs."""
    return list(_PROVIDERS.keys())


__all__ = [
    "get_provider",
    "list_providers",
    "get_provider_ids",
    "CRMProvider",
    "HubSpotProvider",
    "SalesforceProvider",
    "FollowUpBossProvider",
]
