from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.context import AuthContext, require_owner

from . import service
from .schemas import (
    AnnouncementIn,
    AnnouncementOut,
    CreateDealershipIn,
    DealershipOut,
    FingerprintOut,
    OwnerDashboardOut,
    PeopleReadinessOut,
    CoachingActionsOut,
    RemindStoresIn,
    SelectDealershipIn,
)

router = APIRouter()


@router.get("/dealerships", response_model=list[DealershipOut])
def list_dealerships(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.list_dealerships(db, auth)


@router.post("/dealerships", response_model=DealershipOut)
def create_dealership(
    payload: CreateDealershipIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    row = service.create_dealership(db, auth, payload)
    return DealershipOut(
        id=row.id,
        name=row.name,
        brand=row.brand,
        location_name=row.location_name,
        location_city=row.location_city,
        location_region=row.location_region,
        contact_name=(row.settings or {}).get("contact_name") if isinstance(row.settings, dict) else None,
        contact_email=(row.settings or {}).get("contact_email") if isinstance(row.settings, dict) else None,
        kind=row.kind or "dealership",
        is_active=False,
    )


@router.post("/active-dealership")
def select_dealership(
    payload: SelectDealershipIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    unit_id = service.select_dealership(db, auth, payload.unit_id)
    return {"unit_id": str(unit_id)}


@router.get("/managers")
def list_managers(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """All admin/manager profiles across the owner's group."""
    return service.list_managers(db, auth)


@router.get("/dashboard", response_model=OwnerDashboardOut)
def owner_dashboard(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.dashboard(db, auth)


@router.post("/announcements", response_model=AnnouncementOut)
def post_announcement(
    payload: AnnouncementIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    row = service.create_announcement(db, auth, payload)
    return AnnouncementOut(id=row.id, title=row.title, body=row.body, created_at=row.created_at)


@router.post("/reminders")
def remind_stores(
    payload: RemindStoresIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.remind_slow_stores(db, auth, payload)


@router.get("/fingerprints", response_model=FingerprintOut)
def get_fingerprints(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """
    2029 Fingerprint Pinpointers — three signal families:
    - rep_readiness: Rote Compliance vs. Operational Readiness
    - manager_friction: Manager Enablement Friction Index
    - product_gaps: Product Line Execution Gap
    """
    return service.get_fingerprints(db, auth)


@router.get("/people-readiness", response_model=PeopleReadinessOut)
def get_people_readiness(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """
    People & Readiness executive suite — LMS-backed only (no synthetic people).
    Named learners from hatch enrollments; bands from quiz/time/idle signals;
    ramp from enroll progress; confidence gap = quiz vs call scores.
    """
    return service.get_people_readiness(db, auth)


@router.get("/coaching-actions", response_model=CoachingActionsOut)
def get_coaching_actions(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """
    Coaching & Actions executive suite — LMS-backed only.
    Flagged reps from quiz/time/attempt signals; manager lag from pending
    coaching alerts; interventions grouped from those signals. No invented
    revenue lift, due dates, login cadence, or DNA edit counts.
    """
    return service.get_coaching_actions(db, auth)


@router.get("/report.csv")
def export_report(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    data = service.dashboard(db, auth)
    lines = [
        "Dealership,Brand,Active New Hires,Avg Onboarding Days,Module Completion %,Avg Quiz Score,Risk,Dropoffs"
    ]
    for s in data.stores:
        lines.append(
            ",".join(
                [
                    _csv(s.dealership_name),
                    _csv(s.brand),
                    str(s.active_new_hires),
                    "" if s.avg_onboarding_days is None else str(s.avg_onboarding_days),
                    str(s.module_completion_pct),
                    "" if s.avg_quiz_score is None else str(s.avg_quiz_score),
                    s.risk,
                    str(s.high_risk_dropoffs),
                ]
            )
        )
    return PlainTextResponse("\n".join(lines) + "\n", media_type="text/csv")


def _csv(value: str) -> str:
    if "," in value or '"' in value:
        return '"' + value.replace('"', '""') + '"'
    return value
