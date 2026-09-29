from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.context import AuthContext, require_owner

from . import service
from .schemas import (
    ActionDecideIn,
    AgentBriefingOut,
    AnnouncementIn,
    AnnouncementOut,
    BriefingUnreadOut,
    BulkApproveIn,
    BulkUsersIn,
    CoachingActionsOut,
    ConnectIntegrationIn,
    CostAnalysisOut,
    CreateDealershipIn,
    CreateStoreIn,
    DeactivateUserIn,
    DealershipOut,
    DigestActIn,
    DisconnectIntegrationIn,
    DismissRiskIn,
    DnaDiffIn,
    DnaDiffOut,
    DnaRestoreIn,
    FingerprintOut,
    InviteUserIn,
    MergeRegionsIn,
    MessageManagerIn,
    ObjectionCellDetailOut,
    OwnerAssignStoreDnaIn,
    OwnerDashboardOut,
    OwnerInvitationsOut,
    OwnerOnboardingCommitIn,
    OwnerOnboardingCommitOut,
    PeopleReadinessOut,
    PortfolioOverviewOut,
    PortfolioRiskOut,
    RemindStoresIn,
    RenameRegionIn,
    SelectDealershipIn,
    SettingsAdminOut,
    StoreReportOut,
    TrainingDnaOut,
    UpdateMappingsIn,
    UpdateNotificationsIn,
    UpdateStoreIn,
    UpdateUserIn,
)

router = APIRouter()


@router.get("/cost-analysis", response_model=CostAnalysisOut)
def owner_cost_analysis(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """Selected branch's Training Hub usage and configured plan allowances."""
    return service.cost_analysis(db, auth)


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
    db.commit()
    db.refresh(row)
    return service._dealership_to_out(row, is_active=False)


@router.post("/onboarding/commit", response_model=OwnerOnboardingCommitOut)
def commit_owner_onboarding(
    payload: OwnerOnboardingCommitIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    try:
        result = service.commit_owner_onboarding(db, auth, payload)
        db.commit()
        return result
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception:
        db.rollback()
        raise


@router.post("/onboarding/assign-store", response_model=DealershipOut)
def assign_store_dna(
    payload: OwnerAssignStoreDnaIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    try:
        row = service.assign_store_dna(db, auth, payload)
        db.commit()
        return row
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception:
        db.rollback()
        raise


@router.post("/active-dealership")
def select_dealership(
    payload: SelectDealershipIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    unit_id = service.select_dealership(db, auth, payload.unit_id)
    return {"unit_id": str(unit_id) if unit_id else None}


@router.get("/managers")
def list_managers(
    portfolio: bool = False,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """All admin/manager profiles across the owner's group (or selected branch)."""
    return service.list_managers(db, auth, portfolio=portfolio)


@router.get("/invitations", response_model=OwnerInvitationsOut)
def list_owner_invitations(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """Pending, accepted, expired, and revoked email invites across the group."""
    return service.list_owner_invitations(db, auth)


@router.post("/invitations/{invitation_id}/revoke", response_model=OwnerInvitationsOut)
def revoke_owner_invitation(
    invitation_id: UUID,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.revoke_owner_invitation(db, auth, invitation_id)


@router.get("/dashboard", response_model=OwnerDashboardOut)
def owner_dashboard(
    portfolio: bool = False,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.dashboard(db, auth, portfolio=portfolio)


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
    store health snapshots, priority-ranked risks, and portfolio trend series.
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


@router.get("/people-readiness", response_model=PeopleReadinessOut)
def get_people_readiness(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """
    People & Readiness executive suite — LMS-backed only (no synthetic people).
    Named learners from hatch enrollments; bands from quiz/time/idle signals;
    ramp from enroll progress; confidence gap = quiz vs call scores; 90-day
    performance trends from dated quizzes, completions, and roleplays.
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
    due dates, login cadence, or DNA edit counts.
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


@router.post("/notifications/dispatch")
def owner_notifications_dispatch(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """Evaluate live portfolio signals and deliver owner alerts per Settings Admin prefs."""
    return service.dispatch_owner_alerts(db, auth)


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


# ─── Training & Company Information ─────────────────────────────────────────────────


@router.get("/training-dna", response_model=TrainingDnaOut)
def owner_training_dna(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """
    Training & Company Information audit: DNA Manager, Hatch Module Library,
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


# ─── Settings & Admin ───────────────────────────────────────────────────────


@router.get("/settings-admin", response_model=SettingsAdminOut)
def owner_settings_admin(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    """
    Settings & Admin: Users & Roles, Store/Branch Management,
    Notifications Preferences, CRM & Integrations.
    """
    return service.settings_admin(db, auth)


@router.post("/settings-admin/users/invite", response_model=SettingsAdminOut)
def owner_settings_invite_user(
    payload: InviteUserIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_invite_user(db, auth, payload)


@router.post("/settings-admin/users/{user_id}", response_model=SettingsAdminOut)
def owner_settings_update_user(
    user_id: str,
    payload: UpdateUserIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_update_user(db, auth, user_id, payload)


@router.post("/settings-admin/users/{user_id}/deactivate", response_model=SettingsAdminOut)
def owner_settings_deactivate_user(
    user_id: str,
    payload: DeactivateUserIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_deactivate_user(db, auth, user_id, payload)


@router.post("/settings-admin/users/bulk", response_model=SettingsAdminOut)
def owner_settings_bulk_users(
    payload: BulkUsersIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_bulk_users(db, auth, payload)


@router.post("/settings-admin/users/{user_id}/resend", response_model=SettingsAdminOut)
def owner_settings_resend_invite(
    user_id: str,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_resend_invite(db, auth, user_id)


@router.post("/settings-admin/stores", response_model=SettingsAdminOut)
def owner_settings_create_store(
    payload: CreateStoreIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_create_store(db, auth, payload)


@router.post("/settings-admin/stores/{store_id}", response_model=SettingsAdminOut)
def owner_settings_update_store(
    store_id: str,
    payload: UpdateStoreIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_update_store(db, auth, store_id, payload)


@router.post("/settings-admin/regions/{region_id}/rename", response_model=SettingsAdminOut)
def owner_settings_rename_region(
    region_id: str,
    payload: RenameRegionIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_rename_region(db, auth, region_id, payload)


@router.post("/settings-admin/regions/merge", response_model=SettingsAdminOut)
def owner_settings_merge_regions(
    payload: MergeRegionsIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_merge_regions(db, auth, payload)


@router.post("/settings-admin/notifications", response_model=SettingsAdminOut)
def owner_settings_update_notifications(
    payload: UpdateNotificationsIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_update_notifications(db, auth, payload)


@router.post("/settings-admin/integrations/connect", response_model=SettingsAdminOut)
def owner_settings_connect_integration(
    payload: ConnectIntegrationIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_connect_integration(db, auth, payload)


@router.post(
    "/settings-admin/integrations/{integration_id}/disconnect",
    response_model=SettingsAdminOut,
)
def owner_settings_disconnect_integration(
    integration_id: str,
    payload: DisconnectIntegrationIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_disconnect_integration(db, auth, integration_id, payload)


@router.post(
    "/settings-admin/integrations/{integration_id}/mappings",
    response_model=SettingsAdminOut,
)
def owner_settings_update_mappings(
    integration_id: str,
    payload: UpdateMappingsIn,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_owner()),
):
    return service.settings_update_mappings(db, auth, integration_id, payload)


def _csv(value: str) -> str:
    if "," in value or '"' in value:
        return '"' + value.replace('"', '""') + '"'
    return value
