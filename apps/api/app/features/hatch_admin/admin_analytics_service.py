"""Orchestration for admin analytics computed section payloads."""

from __future__ import annotations

from datetime import date
from typing import Optional
from uuid import UUID

from app.database import get_db_session
from app.features.company_dna.profile_strength import compute_profile_strength_gaps
from app.features.company_dna.service import CompanyDnaSalesnestService
from app.features.hatch_admin.admin_analytics_schemas import (
    AdminSectionInsightResponse,
    CoursesSectionResponse,
    ManagerBriefResponse,
    OnboardingSectionResponse,
)
from app.features.hatch_admin.admin_section_insights import (
    build_courses_insights,
    build_crm_insights,
    build_onboarding_insights,
    build_team_insights,
    build_voice_insights,
)
from app.features.hatch_admin.analytics_range import (
    period_metrics_caption,
    resolve_analytics_window,
)
from app.features.hatch_admin.courses_section_analytics import (
    build_course_summary,
    build_lesson_cards,
    build_rep_course_rows,
    filter_heatmap_by_course,
    filter_reps_by_course,
    list_courses_from_heatmap,
)
from app.features.hatch_admin.crm_analytics_computed import (
    build_connection_health_buckets,
    build_crm_sync_summary,
)
from app.features.hatch_admin.manager_brief import build_manager_brief
from app.features.hatch_admin.monitoring_service import HatchMonitoringService
from app.features.hatch_admin.onboarding_section_analytics import (
    build_area_rows,
    build_dna_summary,
    build_gap_rows,
)
from app.features.hatch_admin.org_section_analytics import (
    get_crm_integrations_analytics,
    get_module_attempts_to_pass,
    get_module_time_spent,
    get_voice_live_analytics,
)
from app.features.hatch_admin.voice_analytics_computed import build_voice_summary
from app.models.company_dna import CompanyDna
from app.models.hatch_courses import HatchCourse

ORG_READINESS_DNA_PCT_MIN = 75


def _parse_course_uuid(course_id: Optional[str]) -> Optional[UUID]:
    if not course_id or course_id == "_default":
        return None
    try:
        return UUID(course_id)
    except ValueError:
        return None


class AdminAnalyticsService:
    def __init__(self) -> None:
        self._monitoring = HatchMonitoringService()
        self._dna = CompanyDnaSalesnestService()

    def get_manager_brief(
        self,
        organization_id: UUID,
        user_id: UUID,
        role: str,
        *,
        range_days: int = 30,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        team_id: Optional[str] = None,
    ) -> ManagerBriefResponse:
        overview = self._monitoring.get_analytics_overview(
            organization_id,
            user_id,
            role,
            days=range_days,
            start_date=start_date,
            end_date=end_date,
        )
        reps = list(overview.reps)
        heatmap = list(overview.heatmap)
        if team_id and team_id != "all":
            reps = [r for r in reps if str(r.course_id or "") == team_id]
            if any(c.course_id for c in heatmap):
                heatmap = [c for c in heatmap if str(c.course_id or "") == team_id]
        return build_manager_brief(reps, heatmap)

    def get_section_insight(
        self,
        organization_id: UUID,
        user_id: UUID,
        role: str,
        section: str,
        *,
        range_days: int = 30,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        team_id: Optional[str] = None,
        course_id: Optional[str] = None,
    ) -> AdminSectionInsightResponse:
        window = resolve_analytics_window(range_days, start_date, end_date)
        period = period_metrics_caption(window)

        if section == "team":
            overview = self._monitoring.get_analytics_overview(
                organization_id,
                user_id,
                role,
                days=range_days,
                start_date=start_date,
                end_date=end_date,
            )
            reps = list(overview.reps)
            heatmap = list(overview.heatmap)
            if team_id and team_id != "all":
                reps = [r for r in reps if str(r.course_id or "") == team_id]
                if any(c.course_id for c in heatmap):
                    heatmap = [c for c in heatmap if str(c.course_id or "") == team_id]
            return build_team_insights(reps, heatmap, period)

        if section == "courses":
            overview = self._monitoring.get_analytics_overview(
                organization_id,
                user_id,
                role,
                days=range_days,
                start_date=start_date,
                end_date=end_date,
            )
            heatmap = list(overview.heatmap)
            if course_id:
                heatmap = filter_heatmap_by_course(heatmap, course_id)
            course_title = next((c.course_title for c in heatmap if c.course_title), None)
            return build_courses_insights(heatmap, course_title)

        if section == "voice":
            voice = get_voice_live_analytics(
                organization_id,
                range_days=range_days,
                start_date=start_date,
                end_date=end_date,
            )
            return build_voice_insights(voice, period)

        if section == "crm":
            crm = get_crm_integrations_analytics(
                organization_id,
                range_days=range_days,
                start_date=start_date,
                end_date=end_date,
            )
            return build_crm_insights(crm, period)

        if section == "onboarding":
            gaps, readiness = self._load_onboarding_payload(organization_id)
            return build_onboarding_insights(gaps, readiness)

        return AdminSectionInsightResponse(
            tone="neutral",
            headline="Unknown section",
            summary="",
            highlights=[],
            actions=[],
        )

    def get_courses_section(
        self,
        organization_id: UUID,
        user_id: UUID,
        role: str,
        *,
        range_days: int = 30,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        course_id: Optional[str] = None,
    ) -> CoursesSectionResponse:
        window = resolve_analytics_window(range_days, start_date, end_date)
        overview = self._monitoring.get_analytics_overview(
            organization_id,
            user_id,
            role,
            days=range_days,
            start_date=start_date,
            end_date=end_date,
        )
        cohorts = self._monitoring.get_admin_cohorts(organization_id)
        cohort_dicts = [{"id": c.id, "name": c.name} for c in cohorts.teams]
        heatmap = list(overview.heatmap)
        reps = list(overview.reps)
        courses = list_courses_from_heatmap(heatmap, cohort_dicts)
        selected = course_id or (courses[0].id if courses else None)

        if selected:
            heatmap = filter_heatmap_by_course(heatmap, selected)
            reps = filter_reps_by_course(reps, selected)

        course_uuid = _parse_course_uuid(selected)
        time_data = get_module_time_spent(organization_id, course_id=course_uuid)
        attempts_data = get_module_attempts_to_pass(organization_id, course_id=course_uuid)

        summary = build_course_summary(heatmap, reps)
        lessons = build_lesson_cards(heatmap, time_data, attempts_data)
        rep_rows = build_rep_course_rows(heatmap, reps)
        insight = build_courses_insights(heatmap, summary.course_title)

        return CoursesSectionResponse(
            courses=courses,
            summary=summary,
            lessons=lessons,
            rep_rows=rep_rows,
            section_insight=insight,
            range_days=window.days,
        )

    def get_onboarding_section(self, organization_id: UUID) -> OnboardingSectionResponse:
        gaps, readiness = self._load_onboarding_payload(organization_id)
        summary = build_dna_summary(gaps, readiness)
        areas = build_area_rows(gaps)
        gap_rows = build_gap_rows(gaps)
        insight = build_onboarding_insights(gaps, readiness)
        return OnboardingSectionResponse(
            gaps=gaps,
            readiness=readiness,
            summary=summary,
            areas=areas,
            gap_rows=gap_rows,
            section_insight=insight,
        )

    def enrich_voice_response(self, response, *, period_caption: str):
        from app.features.hatch_admin.monitoring_schemas import VoiceLiveAnalyticsResponse

        if not isinstance(response, VoiceLiveAnalyticsResponse):
            return response
        return response.model_copy(
            update={
                "summary": build_voice_summary(response),
                "section_insight": build_voice_insights(response, period_caption),
            }
        )

    def enrich_crm_response(self, response, *, period_caption: str):
        from app.features.hatch_admin.monitoring_schemas import CrmIntegrationsAnalyticsResponse

        if not isinstance(response, CrmIntegrationsAnalyticsResponse):
            return response
        return response.model_copy(
            update={
                "sync_summary": build_crm_sync_summary(response),
                "connection_health": build_connection_health_buckets(response.connections),
                "section_insight": build_crm_insights(response, period_caption),
            }
        )

    def enrich_team_response(
        self,
        response,
        *,
        reps,
        heatmap,
        period_caption: str,
    ):
        from app.features.hatch_admin.monitoring_schemas import TeamAnalyticsResponse

        if not isinstance(response, TeamAnalyticsResponse):
            return response
        return response.model_copy(
            update={
                "manager_brief": build_manager_brief(reps, heatmap),
                "section_insight": build_team_insights(reps, heatmap, period_caption),
            }
        )

    def _load_onboarding_payload(
        self, organization_id: UUID
    ) -> tuple[Optional[dict], Optional[dict]]:
        gaps_dict: Optional[dict] = None
        readiness: Optional[dict] = None

        try:
            wire = self._dna.get_or_create(organization_id)
            gaps_resp = compute_profile_strength_gaps(wire)
            gaps_dict = gaps_resp.model_dump()
        except Exception:
            gaps_dict = None

        with get_db_session() as db:
            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            dna_pct = 0
            if dna and isinstance(dna.health_scores, dict):
                try:
                    dna_pct = int(round(float(dna.health_scores.get("overall", 0) or 0)))
                except (TypeError, ValueError):
                    dna_pct = 0
            published_count = (
                db.query(HatchCourse)
                .filter(
                    HatchCourse.organization_id == organization_id,
                    HatchCourse.status == "published",
                )
                .count()
            )

        has_published = published_count > 0
        readiness = {
            "dna_pct": dna_pct,
            "has_published_course": has_published,
            "published_course_count": published_count,
            "ready": dna_pct >= ORG_READINESS_DNA_PCT_MIN and has_published,
            "blocked": False,
            "thresholds": {"dna_pct_min": ORG_READINESS_DNA_PCT_MIN},
        }
        return gaps_dict, readiness
