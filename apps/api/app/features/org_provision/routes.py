"""
Internal org-admin provisioning — not for end-user self-signup.

POST /api/internal/provision-org
Header: X-Provision-Key: <PROVISION_SERVICE_KEY>
"""

import logging
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db

from . import service
from .schemas import ProvisionOrgAdminRequest, ProvisionOrgAdminResponse

logger = logging.getLogger(__name__)

router = APIRouter()


def require_provision_service_key(
    x_provision_key: str = Header(..., alias="X-Provision-Key"),
) -> None:
    expected = (settings.PROVISION_SERVICE_KEY or "").strip()
    if not expected:
        raise HTTPException(
            status_code=503,
            detail="Org provisioning is not configured (PROVISION_SERVICE_KEY unset).",
        )
    if not secrets.compare_digest(x_provision_key, expected):
        raise HTTPException(status_code=403, detail="Invalid provision key")


@router.post("/provision-org", response_model=ProvisionOrgAdminResponse)
async def provision_org_admin(
    payload: ProvisionOrgAdminRequest,
    db: Session = Depends(get_db),
    _: None = Depends(require_provision_service_key),
) -> ProvisionOrgAdminResponse:
    """
    Create a new organization and org-admin account with a temporary password.

    Sends welcome email via Resend when configured. Does not expose the temp password
    in the response when email delivery succeeds.
    """
    try:
        result = service.provision_org_admin(
            db,
            email=str(payload.email),
            org_name=payload.org_name,
            admin_name=payload.admin_name,
        )
        db.commit()
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        db.rollback()
        logger.exception("provision-org failed: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to provision organization") from exc

    include_password = not result.email_sent
    return ProvisionOrgAdminResponse(
        success=True,
        organization_id=str(result.organization_id),
        user_id=str(result.user_id),
        email=result.email,
        organization_name=result.organization_name,
        login_url=result.login_url,
        email_sent=result.email_sent,
        email_provider_configured=bool((settings.RESEND_API_KEY or "").strip()),
        email_error=result.email_error,
        temporary_password=result.temporary_password if include_password else None,
    )
