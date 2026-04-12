"""Authorization helpers for org-scoped and owner-scoped leads."""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from app.models.leads import Lead


def user_can_access_lead(
    lead: Lead,
    *,
    user_id: UUID,
    org_id: Optional[UUID],
) -> bool:
    if lead.user_id == user_id:
        return True
    if org_id is not None and lead.organization_id == org_id:
        return True
    return False
