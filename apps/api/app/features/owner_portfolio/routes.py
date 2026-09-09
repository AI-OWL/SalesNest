from __future__ import annotations

from uuid import UUID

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
    DismissRiskIn,
    FingerprintOut,
    MessageManagerIn,
    OwnerDashboardOut,
    PortfolioOverviewOut,
    PortfolioRiskOut,
    RemindStoresIn,
    SelectDealershipIn,
    StoreReportOut,
    AgentBriefingOut,
    BriefingUnreadOut,
    DigestActIn,
    ActionDecideIn,
    BulkApproveIn,
    TrainingDnaOut,
    DnaRestoreIn,
    DnaDiffIn,
    DnaDiffOut,
    ObjectionCellDetailOut,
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


@router.get("/overview", response_model=PortfolioOverviewOut)
def owner_portfolio_overview(
    include_resolved: bool = False,
    trend_range: str = "90d",
    compare_yoy: bool = False,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """
    Portfolio Overview landing payload:
    store health snapshots, dollar-ranked risks, and portfolio trend series.
    """
    return service.portfolio_overview(
        db,
        auth,
        include_resolved_risks=include_resolved,
        trend_range=trend_range,
        compare_yoy=compare_yoy,
    )


@router.get("/stores/{dealership_id}/report", response_model=StoreReportOut)
def owner_store_report(
    dealership_id: UUID,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """End-to-end owner report card for one branch."""
    return service.store_report(db, auth, dealership_id)


@router.post("/risks/dismiss", response_model=PortfolioRiskOut)
def dismiss_risk(
    payload: DismissRiskIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.dismiss_portfolio_risk(db, auth, payload)


@router.post("/risks/message-manager")
def message_manager(
    payload: MessageManagerIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.message_store_manager(db, auth, payload)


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


# ─── Agent Briefing ─────────────────────────────────────────────────────────


@router.get("/briefing", response_model=AgentBriefingOut)
def owner_agent_briefing(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """
    Agent Briefing inbox: Weekly Digest, Action Items & Approvals, Alerts History.
    """
    return service.agent_briefing(db, auth)


@router.get("/briefing/unread-count", response_model=BriefingUnreadOut)
def owner_briefing_unread_count(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.agent_briefing_unread(db, auth)


@router.post("/briefing/entries/{entry_id}/act", response_model=AgentBriefingOut)
def owner_briefing_act_on_entry(
    entry_id: str,
    payload: DigestActIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.agent_briefing_act(db, auth, entry_id, payload)


@router.post("/briefing/actions/{action_id}/decide", response_model=AgentBriefingOut)
def owner_briefing_decide_action(
    action_id: str,
    payload: ActionDecideIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.agent_briefing_decide(db, auth, action_id, payload)


@router.post("/briefing/actions/bulk-approve", response_model=AgentBriefingOut)
def owner_briefing_bulk_approve(
    payload: BulkApproveIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.agent_briefing_bulk_approve(db, auth, payload)


# ─── Training & Company DNA ─────────────────────────────────────────────────


@router.get("/training-dna", response_model=TrainingDnaOut)
def owner_training_dna(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """
    Training & Company DNA audit: DNA Manager, Hatch Module Library,
    Objection Bank / Fingerprint Pinpoint.
    """
    return service.training_dna(db, auth)


@router.post(
    "/training-dna/dna/{item_id}/restore",
    response_model=TrainingDnaOut,
)
def owner_training_dna_restore(
    item_id: str,
    payload: DnaRestoreIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.training_dna_restore(db, auth, item_id, payload)


@router.post(
    "/training-dna/dna/{item_id}/diff",
    response_model=DnaDiffOut,
)
def owner_training_dna_diff(
    item_id: str,
    payload: DnaDiffIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.training_dna_diff(db, auth, item_id, payload)


@router.get(
    "/training-dna/objections/{category_id}/stores/{store_id}",
    response_model=ObjectionCellDetailOut,
)
def owner_training_dna_objection_cell(
    category_id: str,
    store_id: UUID,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.training_dna_objection_cell(db, auth, category_id, str(store_id))


def _csv(value: str) -> str:
    if "," in value or '"' in value:
        return '"' + value.replace('"', '""') + '"'
    return value
