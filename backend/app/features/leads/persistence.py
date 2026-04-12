"""Helpers for ingesting leads from webhooks into the shared Lead model."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta
from typing import Any, Optional, Tuple
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.leads import Lead
from app.models.organizations import Organization
from app.models.profiles import Profile


def get_default_ingest_user_id(db: Session, org_id: UUID) -> UUID:
    """Pick an owner/admin profile for the org, else any member — required because Lead.user_id is NOT NULL."""
    owner = (
        db.query(Profile)
        .filter(Profile.organization_id == org_id, Profile.role.in_(["owner", "admin"]))
        .order_by(Profile.created_at)
        .first()
    )
    if owner:
        return owner.id
    any_rep = (
        db.query(Profile)
        .filter(Profile.organization_id == org_id)
        .order_by(Profile.created_at)
        .first()
    )
    if not any_rep:
        raise ValueError(f"No profile found for organization {org_id}")
    return any_rep.id


def get_meta_page_access_token(db: Session, org_id: UUID, page_id: str) -> Optional[str]:
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org or not org.settings:
        return None
    tokens = (org.settings or {}).get("meta_page_tokens") or {}
    return tokens.get(str(page_id))


def _normalize_phone_digits(phone: Optional[str]) -> str:
    if not phone:
        return ""
    digits = "".join(c for c in phone if c.isdigit())
    if len(digits) >= 10:
        return digits[-10:]
    return digits


def find_ingest_duplicate_lead_id(
    db: Session,
    org_id: UUID,
    *,
    email: Optional[str],
    phone: Optional[str],
    lead_metadata: Optional[dict[str, Any]],
) -> Optional[UUID]:
    """
    Same email within 24h, or same phone + same vehicle interest within 48h → duplicate.
    """
    now = datetime.utcnow()
    email_norm = (email or "").strip().lower()
    phone_norm = _normalize_phone_digits(phone)
    vehicle_norm = (
        (((lead_metadata or {}).get("automotive") or {}).get("vehicle_model") or "")
        .strip()
        .lower()[:120]
    )

    if email_norm:
        since = now - timedelta(hours=24)
        rows = db.query(Lead).filter(Lead.organization_id == org_id, Lead.created_at >= since).all()
        for row in rows:
            if (row.email or "").strip().lower() == email_norm:
                return row.id

    if phone_norm and vehicle_norm:
        since = now - timedelta(hours=48)
        rows = db.query(Lead).filter(Lead.organization_id == org_id, Lead.created_at >= since).all()
        for row in rows:
            if _normalize_phone_digits(row.phone) != phone_norm:
                continue
            v2 = (
                (((row.lead_metadata or {}).get("automotive") or {}).get("vehicle_model") or "")
                .strip()
                .lower()[:120]
            )
            if v2 == vehicle_norm:
                return row.id
    return None


def get_org_google_lead_webhook_key(db: Session, org_id: UUID) -> Optional[str]:
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org or not org.settings:
        return None
    return (org.settings or {}).get("google_ads_lead_webhook_key")


def create_ingested_lead(
    db: Session,
    *,
    org_id: UUID,
    source: str,
    source_detail: str,
    source_id: Optional[str],
    first_name: str,
    last_name: str,
    email: Optional[str],
    phone: Optional[str],
    lead_metadata: Optional[dict[str, Any]] = None,
) -> Tuple[UUID, bool]:
    dup = find_ingest_duplicate_lead_id(
        db, org_id, email=email, phone=phone, lead_metadata=lead_metadata
    )
    if dup:
        return dup, False

    user_id = get_default_ingest_user_id(db, org_id)
    meta: dict[str, Any] = dict(lead_metadata or {})
    if source_detail:
        meta["source_detail"] = source_detail[:2000]
    lead = Lead(
        id=uuid.uuid4(),
        user_id=user_id,
        organization_id=org_id,
        first_name=first_name or None,
        last_name=last_name or None,
        email=email or None,
        phone=phone or None,
        source=source[:50] if source else "manual",
        source_id=source_id,
        enrichment_status="pending",
        lead_metadata=meta,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    db.add(lead)
    db.flush()
    db.refresh(lead)
    return lead.id, True
