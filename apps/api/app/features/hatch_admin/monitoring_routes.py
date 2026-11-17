"""
Hatch Admin Monitoring Routes - Endpoints for monitoring rep progress
"""

import logging
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth import AuthContext, require_admin

from .admin_analytics_schemas import (
    AdminSectionInsightResponse,
    CoursesSectionResponse,
    ManagerBriefResponse,
    OnboardingSectionResponse,
    TeamResultsResponse,
)
from .admin_analytics_service import AdminAnalyticsService
from .analytics_range import period_metrics_caption, resolve_analytics_window
from .monitoring_schemas import (
    AdminCohortsResponse,
    AllRepsProgressResponse,
    AnalyticsOverviewResponse,
    AnalyticsSearchableMembersResponse,
    CrmIntegrationsAnalyticsResponse,
    MemberAnalyticsSliceResponse,
    ModuleAnalyticsResponse,
    ModuleAttemptsToPassResponse,
    ModuleHealthUpdateRequest,
    ModuleHealthUpdateResponse,
    ModuleTimeSpentResponse,
    RagJobsSummaryResponse,
    RepDetailedProgress,
    RepFlagCreateRequest,
    RepFlagsListResponse,
    RepSkillAnalyticsResponse,
    TeamAnalyticsResponse,
    VoiceLiveAnalyticsResponse,
)
from .monitoring_service import (
    HatchMonitoringService,
    narrow_learner_ids_to_team_scope,
    resolve_monitored_learner_user_ids,
)
from .org_section_analytics import (
    get_crm_integrations_analytics,
    get_module_attempts_to_pass,
    get_module_time_spent,
    get_rag_jobs_this_month,
    get_voice_live_analytics,
)
from .team_results_analytics import (
    get_team_results_people,
    get_team_results_skills,
    get_team_results_trend,
)

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/progress", response_model=AllRepsProgressResponse)
def get_all_reps_progress(auth: AuthContext = Depends(require_admin())):
    """Get progress summary for all enrolled reps in the organization."""
    service = HatchMonitoringService()
    return service.get_all_reps_progress(auth.org_id, auth.user_id, auth.role)


@router.get("/analytics/members", response_model=AnalyticsSearchableMembersResponse)
def get_analytics_searchable_members(auth: AuthContext = Depends(require_admin())):
    """Members the viewer may search in analytics (invited reps for admin/manager)."""
    service = HatchMonitoringService()
    return service.get_searchable_members(auth.org_id, auth.user_id, auth.role)


@router.get("/analytics/team", response_model=TeamAnalyticsResponse)
def get_team_analytics(
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    auth: AuthContext = Depends(require_admin()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    monitoring = HatchMonitoringService()
    admin = AdminAnalyticsService()
    overview = monitoring.get_analytics_overview(
        auth.org_id,
        auth.user_id,
        auth.role,
        days=range_days,
        start_date=start_date,
        end_date=end_date,
    )
    team = monitoring.get_team_analytics(
        auth.org_id,
        auth.user_id,
        auth.role,
        days=range_days,
        start_date=start_date,
        end_date=end_date,
    )
    window = resolve_analytics_window(range_days, start_date, end_date)
    return admin.enrich_team_response(
        team,
        organization_id=auth.org_id,
        viewer_id=auth.user_id,
        viewer_role=auth.role,
        reps=list(overview.reps),
        heatmap=list(team.heatmap),
        period_caption=period_metrics_caption(window),
        period_days=window.days,
        start_dt=window.start_dt,
        end_dt=window.end_dt,
    )


@router.get("/analytics/voice-live", response_model=VoiceLiveAnalyticsResponse)
def get_voice_live_analytics_route(
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    team_id: Optional[str] = None,
    auth: AuthContext = Depends(require_admin()),
):
    """Practice sessions + captured live calls. No VAD/latency (not in DB)."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    admin = AdminAnalyticsService()
    window = resolve_analytics_window(range_days, start_date, end_date)
    from app.database import get_db_session

    with get_db_session() as db:
        learner_ids = resolve_monitored_learner_user_ids(db, auth.org_id, auth.user_id, auth.role)
        if team_id and team_id != "all":
            learner_ids = narrow_learner_ids_to_team_scope(db, auth.org_id, team_id, learner_ids)
    payload = get_voice_live_analytics(
        auth.org_id,
        range_days=range_days,
        start_date=start_date,
        end_date=end_date,
        learner_user_ids=learner_ids,
    )
    return admin.enrich_voice_response(payload, period_caption=period_metrics_caption(window))


@router.get("/analytics/crm-integrations", response_model=CrmIntegrationsAnalyticsResponse)
def get_crm_integrations_analytics_route(
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    auth: AuthContext = Depends(require_admin()),
):
    """CRM + workspace connection health. Cheap COUNT/GROUP BY — review before large orgs."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    admin = AdminAnalyticsService()
    window = resolve_analytics_window(range_days, start_date, end_date)
    payload = get_crm_integrations_analytics(
        auth.org_id, range_days=range_days, start_date=start_date, end_date=end_date
    )
    return admin.enrich_crm_response(payload, period_caption=period_metrics_caption(window))


@router.get("/analytics/section-insights", response_model=AdminSectionInsightResponse)
def get_section_insights(
    section: str,
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    team_id: Optional[str] = None,
    course_id: Optional[str] = None,
    auth: AuthContext = Depends(require_admin()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    admin = AdminAnalyticsService()
    return admin.get_section_insight(
        auth.org_id,
        auth.user_id,
        auth.role,
        section,
        range_days=range_days,
        start_date=start_date,
        end_date=end_date,
        team_id=team_id,
        course_id=course_id,
    )


@router.get("/analytics/manager-brief", response_model=ManagerBriefResponse)
def get_manager_brief_route(
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    team_id: Optional[str] = None,
    auth: AuthContext = Depends(require_admin()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    admin = AdminAnalyticsService()
    return admin.get_manager_brief(
        auth.org_id,
        auth.user_id,
        auth.role,
        range_days=range_days,
        start_date=start_date,
        end_date=end_date,
        team_id=team_id,
    )


@router.get("/analytics/courses-section", response_model=CoursesSectionResponse)
def get_courses_section_route(
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    course_id: Optional[str] = None,
    team_id: Optional[str] = None,
    auth: AuthContext = Depends(require_admin()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    admin = AdminAnalyticsService()
    return admin.get_courses_section(
        auth.org_id,
        auth.user_id,
        auth.role,
        range_days=range_days,
        start_date=start_date,
        end_date=end_date,
        course_id=course_id,
        team_id=team_id,
    )


@router.get("/analytics/team-results", response_model=TeamResultsResponse)
def get_team_results_route(
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    team_id: Optional[str] = None,
    auth: AuthContext = Depends(require_admin()),
):
    """Team Results page (Phase 1): team trend vs prior period + per-rep readiness/skills."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    from app.database import get_db_session
    from app.features.team.org_rep_roster import list_invited_accepted_rep_ids

    window = resolve_analytics_window(range_days, start_date, end_date)
    with get_db_session() as db:
        rep_ids = list_invited_accepted_rep_ids(db, auth.org_id)
        if team_id and team_id != "all":
            from .monitoring_service import narrow_learner_ids_to_team_scope

            scoped = narrow_learner_ids_to_team_scope(
                db, auth.org_id, team_id, set(rep_ids)
            )
            rep_ids = [uid for uid in rep_ids if uid in scoped]

    admin = AdminAnalyticsService()
    courses = admin.get_courses_section(
        auth.org_id,
        auth.user_id,
        auth.role,
        range_days=range_days,
        start_date=start_date,
        end_date=end_date,
    )
    course_by_user = {row.user_id: row for row in courses.rep_rows}

    trend = get_team_results_trend(rep_ids, window)
    people = get_team_results_people(rep_ids, window, course_by_user)
    skills = get_team_results_skills(rep_ids, window)

    return TeamResultsResponse(trend=trend, people=people, skills=skills, range_days=window.days)


@router.get("/analytics/onboarding-section", response_model=OnboardingSectionResponse)
def get_onboarding_section_route(auth: AuthContext = Depends(require_admin())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    admin = AdminAnalyticsService()
    return admin.get_onboarding_section(auth.org_id, role=getattr(auth, "role", None))


@router.get("/analytics/rag-jobs", response_model=RagJobsSummaryResponse)
def get_rag_jobs_summary(auth: AuthContext = Depends(require_admin())):
    """Onboarding RAG job count for the current calendar month."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    return get_rag_jobs_this_month(auth.org_id)


@router.get("/analytics/overview", response_model=AnalyticsOverviewResponse)
def get_analytics_overview(
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    auth: AuthContext = Depends(require_admin()),
):
    """Unified admin analytics payload — one request for the overview page."""
    service = HatchMonitoringService()
    return service.get_analytics_overview(
        auth.org_id,
        auth.user_id,
        auth.role,
        days=range_days,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/analytics/member/{user_id}", response_model=MemberAnalyticsSliceResponse)
def get_member_analytics_slice(
    user_id: str,
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    auth: AuthContext = Depends(require_admin()),
):
    """Member drill-down without reloading team overview."""
    service = HatchMonitoringService()
    return service.get_member_analytics_slice(
        auth.org_id,
        user_id,
        auth.user_id,
        auth.role,
        days=range_days,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/analytics/module/{module_id}", response_model=ModuleAnalyticsResponse)
def get_module_analytics(
    module_id: str,
    range_days: int = 30,
    auth: AuthContext = Depends(require_admin()),
):
    """Per-module drill-down for workspace module performance modal."""
    service = HatchMonitoringService()
    result = service.get_module_analytics(
        auth.org_id, module_id, auth.user_id, auth.role, days=range_days
    )
    if not result:
        raise HTTPException(status_code=404, detail="Module not found")
    return result


@router.patch("/analytics/module/{module_id}/health", response_model=ModuleHealthUpdateResponse)
def update_module_health(
    module_id: str,
    payload: ModuleHealthUpdateRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Persist manager health override for a module."""
    if payload.health_status not in ("on_track", "at_risk", "behind"):
        raise HTTPException(status_code=400, detail="Invalid health_status")
    service = HatchMonitoringService()
    ok = service.update_module_health(auth.org_id, module_id, payload.health_status)
    if not ok:
        raise HTTPException(status_code=404, detail="Module not found")
    return ModuleHealthUpdateResponse(
        health_status=payload.health_status,
        health_status_source="manual",
    )


@router.get("/progress/{user_id}", response_model=RepDetailedProgress)
def get_rep_progress(user_id: str, auth: AuthContext = Depends(require_admin())):
    """Get detailed progress for a specific rep."""
    service = HatchMonitoringService()
    result = service.get_rep_detailed_progress(auth.org_id, user_id, auth.user_id, auth.role)
    if not result:
        raise HTTPException(status_code=404, detail="No enrollment found for this user")
    return result


@router.get("/cohorts", response_model=AdminCohortsResponse)
def get_admin_cohorts(auth: AuthContext = Depends(require_admin())):
    """Hatch course cohorts for team skill analytics team selector."""
    service = HatchMonitoringService()
    return service.get_admin_cohorts(auth.org_id)


@router.get("/reps/{user_id}/skill-analytics", response_model=RepSkillAnalyticsResponse)
def get_rep_skill_analytics(
    user_id: str,
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchMonitoringService()
    return service.get_rep_skill_analytics(
        auth.org_id,
        user_id,
        range_days=range_days,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/analytics/hatch-leaderboard")
def get_hatch_analytics_leaderboard(
    course_id: Optional[str] = None,
    auth: AuthContext = Depends(require_admin()),
):
    """Same row shape as GET /api/hatch/leaderboard, org-scoped for admins."""
    from uuid import UUID as _UUID

    from app.features.hatch_leaderboard.service import build_org_hatch_leaderboard

    cid = None
    if course_id and course_id not in ("all", "undefined"):
        try:
            cid = _UUID(course_id)
        except ValueError:
            cid = None
    rows, _total = build_org_hatch_leaderboard(auth.org_id, cid)
    return rows


@router.get("/analytics/module-time", response_model=ModuleTimeSpentResponse)
def get_module_time_spent_route(
    course_id: Optional[str] = None,
    auth: AuthContext = Depends(require_admin()),
):
    from uuid import UUID as _UUID

    cid = None
    if course_id and course_id not in ("all", "undefined"):
        try:
            cid = _UUID(course_id)
        except ValueError:
            cid = None
    return get_module_time_spent(auth.org_id, cid)


@router.get("/analytics/module-attempts-to-pass", response_model=ModuleAttemptsToPassResponse)
def get_module_attempts_to_pass_route(
    course_id: Optional[str] = None,
    auth: AuthContext = Depends(require_admin()),
):
    from uuid import UUID as _UUID

    cid = None
    if course_id and course_id not in ("all", "undefined"):
        try:
            cid = _UUID(course_id)
        except ValueError:
            cid = None
    return get_module_attempts_to_pass(auth.org_id, cid)


@router.get("/rep-flags", response_model=RepFlagsListResponse)
def list_rep_flags(auth: AuthContext = Depends(require_admin())):
    service = HatchMonitoringService()
    return service.list_rep_flags(auth.org_id, auth.user_id)


@router.post("/rep-flags", status_code=201)
def create_rep_flag(
    payload: RepFlagCreateRequest,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchMonitoringService()
    service.create_rep_flag(auth.org_id, auth.user_id, payload.rep_id, payload.reason)
    return {"ok": True}
