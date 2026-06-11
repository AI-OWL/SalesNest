"""
Secure encrypted storage for Slack, Google, and CRM OAuth tokens.
"""

from app.models.crm_connections import CRMConnection
from app.models.workspace import WorkspaceConnection

__all__ = ["CRMConnection", "WorkspaceConnection"]
