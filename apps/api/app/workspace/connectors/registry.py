"""Connector registry — O(1) lookup by provider id."""

from typing import Callable, Dict, Optional

from app.workspace.connectors.base import BaseWorkspaceConnector
from app.workspace.connectors.google.drive import GoogleDriveConnector

_factory: Dict[str, Callable[[], BaseWorkspaceConnector]] = {}


def register_connector(provider_id: str, factory: Callable[[], BaseWorkspaceConnector]) -> None:
    _factory[provider_id] = factory


def get_connector(
    provider_id: str, *, google_client_id: str = "", google_client_secret: str = ""
) -> Optional[BaseWorkspaceConnector]:
    if provider_id == "google_drive":
        return GoogleDriveConnector(google_client_id, google_client_secret)
    factory = _factory.get(provider_id)
    return factory() if factory else None


def list_connector_ids() -> list[str]:
    return ["google_drive", *_factory.keys()]
