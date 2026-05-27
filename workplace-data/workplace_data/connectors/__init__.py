"""Vendor API clients (Slack, Google, Microsoft) — no DB, no LLM."""

from .google import GoogleWorkplaceClient
from .microsoft import MicrosoftWorkplaceClient
from .slack import SlackClient

__all__ = ["SlackClient", "GoogleWorkplaceClient", "MicrosoftWorkplaceClient"]
