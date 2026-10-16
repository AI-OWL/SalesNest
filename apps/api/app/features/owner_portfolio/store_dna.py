"""Store-scoped Company Information completion.

Copy is always a new independent ``company_dna`` row per destination org
(new primary key, no FK / source_dna_id). Editing one store later must not
mutate another.

``store_dna_complete`` is evaluated from live DB state (never from invite
payloads).
"""

from __future__ import annotations

import copy
from datetime import datetime, timezone
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy.orm import Session

from app.features.auth.role_model import is_dealership_admin_role, is_owner_role
from app.models.company_dna import CompanyDna
from app.models.organizations import Organization
from app.models.profiles import Profile

DNA_COPY_SKIP_COLUMNS = frozenset({"id", "organization_id", "created_at", "updated_at"})


def _health_overall(dna: CompanyDna | None) -> int:
    if not dna:
        return 0
    scores = dna.health_scores if isinstance(dna.health_scores, dict) else {}
    raw = scores.get("overall")
    try:
        return int(round(float(raw)))
    except (TypeError, ValueError):
        return 0


# Shell rows (company name only) often score ~3% — hide until setup starts or score is meaningful.
DNA_PORTFOLIO_DISPLAY_MIN = 15


def owner_portfolio_dna_completion_pct(
    org: Organization,
    dna: CompanyDna | None,
) -> float | None:
    """DNA % for owner portfolio tables; None means not started / no meaningful progress."""
    if not dna:
        return None
    scores = dna.health_scores if isinstance(dna.health_scores, dict) else {}
    raw = scores.get("overall")
    if raw is None:
        return None
    try:
        pct = float(raw)
    except (TypeError, ValueError):
        return None

    if org.dna_completed_at is not None:
        return pct
    if (org.dna_setup_mode or "").strip().lower() == "done":
        return pct

    mode = (org.dna_setup_mode or "later").strip().lower()
    if mode in {"self", "invite"}:
        return pct

    if pct < DNA_PORTFOLIO_DISPLAY_MIN:
        return None
    return pct


def store_dna_complete(db: Session, org_id: UUID | None) -> bool:
    """Live check: this dealership's DNA is done (store, not person)."""
    if not org_id:
        return False
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        return False
    if org.dna_completed_at is not None:
        return True
    if (org.dna_setup_mode or "").strip().lower() == "done":
        return True
    from app.features.onboarding_rag.gap_check import DNA_COMPLETENESS_THRESHOLD

    dna = db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first()
    return _health_overall(dna) >= DNA_COMPLETENESS_THRESHOLD


def mark_store_dna_complete(db: Session, org_id: UUID) -> Organization | None:
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        return None
    now = datetime.now(timezone.utc)
    org.dna_completed_at = org.dna_completed_at or now
    org.dna_setup_mode = "done"
    db.flush()
    return org


def apply_store_dna_assignment(
    org: Organization,
    *,
    mode: str,
    assignee_email: str | None = None,
) -> None:
    normalized = (mode or "later").strip().lower()
    if normalized not in {"self", "invite", "later", "done"}:
        normalized = "later"
    org.dna_setup_mode = normalized
    email = (assignee_email or "").strip().lower() or None
    org.dna_assignee_email = email if normalized == "invite" else None


def _clone_json(value: Any) -> Any:
    if isinstance(value, (dict, list)):
        return copy.deepcopy(value)
    return value


def copy_company_dna_to_store(
    db: Session,
    *,
    source_org_id: UUID,
    dest_org_id: UUID,
) -> CompanyDna | None:
    """Duplicate DNA onto dest as a fully independent row (no shared reference)."""
    if source_org_id == dest_org_id:
        src = db.query(CompanyDna).filter(CompanyDna.organization_id == source_org_id).first()
        return src
    source = db.query(CompanyDna).filter(CompanyDna.organization_id == source_org_id).first()
    if not source:
        return None
    dest_org = db.query(Organization).filter(Organization.id == dest_org_id).first()
    if not dest_org:
        return None

    dest = db.query(CompanyDna).filter(CompanyDna.organization_id == dest_org_id).first()
    now = datetime.now(timezone.utc)
    if dest is None:
        dest = CompanyDna(
            id=uuid4(),
            organization_id=dest_org_id,
            company_name=(dest_org.name or source.company_name or "Company")[:255],
            created_at=now,
            updated_at=now,
        )
        db.add(dest)
        db.flush()

    for col in CompanyDna.__table__.columns:
        key = col.name
        if key in DNA_COPY_SKIP_COLUMNS:
            continue
        dest.__setattr__(key, _clone_json(getattr(source, key)))

    if dest_org.name:
        dest.company_name = dest_org.name[:255]
    dest.updated_at = now
    mark_store_dna_complete(db, dest_org_id)
    db.flush()
    return dest


def copy_company_dna_to_stores(
    db: Session,
    *,
    source_org_id: UUID,
    dest_org_ids: list[UUID],
) -> list[str]:
    copied: list[str] = []
    for dest_id in dest_org_ids:
        row = copy_company_dna_to_store(db, source_org_id=source_org_id, dest_org_id=dest_id)
        if row is not None:
            copied.append(str(dest_id))
    return copied


def skip_admin_onboarding_because_store_dna_done(profile: Profile) -> None:
    """Person gate: invited manager must not re-run DNA when the store is already done."""
    profile.onboarding_completed = True
    profile.account_type = profile.account_type or "team"
    profile.onboarding_path = profile.onboarding_path or "team"
    od = dict(profile.onboarding_data) if isinstance(profile.onboarding_data, dict) else {}
    od["dna_review_pending"] = False
    od["store_dna_already_complete"] = True
    profile.onboarding_data = od


def maybe_skip_admin_onboarding_if_store_dna_complete(db: Session, profile: Profile | None) -> bool:
    if not profile or is_owner_role(profile.role):
        return False
    if not is_dealership_admin_role(profile.role):
        return False
    if not store_dna_complete(db, profile.organization_id):
        return False
    if profile.onboarding_completed and not (
        isinstance(profile.onboarding_data, dict)
        and profile.onboarding_data.get("dna_review_pending")
    ):
        return True
    skip_admin_onboarding_because_store_dna_done(profile)
    db.flush()
    return True
