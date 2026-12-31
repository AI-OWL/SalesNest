"""Registry of supported providers."""

from .base import BaseIntegrationAdapter
from .calendar import GoogleCalendar, OutlookCalendar
from .crm import CrmAdapter, Dynamics, HubSpot, Salesforce
from .recorders import Aircall, Chorus, CustomWebhook, Dialpad, Gong, GoogleMeet, Teams, Zoom
from .workspace import GoogleDrive, Notion, Slack, Workday

ADAPTERS: dict[str, BaseIntegrationAdapter] = {
    a.provider: a
    for a in (
        Salesforce(),
        HubSpot(),
        Dynamics(),
        Gong(),
        Chorus(),
        Aircall(),
        Dialpad(),
        Zoom(),
        GoogleMeet(),
        Teams(),
        GoogleCalendar(),
        OutlookCalendar(),
        Slack(),
        GoogleDrive(),
        Notion(),
        Workday(),
        CustomWebhook(),
    )
}


def adapter(provider: str) -> BaseIntegrationAdapter:
    if provider not in ADAPTERS:
        raise LookupError("Integration not found")
    return ADAPTERS[provider]


__all__ = ["ADAPTERS", "adapter", "BaseIntegrationAdapter", "CrmAdapter"]
