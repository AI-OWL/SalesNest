"""Orchestration for admin analytics computed section payloads."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Optional
from uuid import UUID

from app.database import get_db_session
from app.features.company_dna.profile_strength import compute_profile_strength_gaps
from app.features.company_dna.service import CompanyDnaSalesnestService, _dna_to_wire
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
    build_dropoff_by_module,
    build_lesson_cards,
    build_rep_course_rows,
    build_time_outliers,
    filter_heatmap_by_course,
    filter_reps_by_course,
    list_courses_from_heatmap,
)
from app.features.hatch_admin.crm_analytics_computed import (
    build_connection_health_buckets,
    build_crm_sync_summary,
)
from app.features.hatch_admin.dna_advanced_analytics import (
    build_dna_coverage,
    build_dna_freshness,
    build_dna_performance,
    infer_dna_upload_source,
    score_dna_quality,
)
from app.features.hatch_admin.manager_brief import build_manager_brief
from app.features.hatch_admin.monitoring_service import (
    HatchMonitoringService,
    filter_overview_reps_and_heatmap_by_team_scope,
    narrow_learner_ids_to_team_scope,
    resolve_monitored_learner_user_ids,
)
from app.features.hatch_admin.onboarding_section_analytics import (
    build_area_rows,
    build_dna_health_distribution,
    build_dna_summary,
    build_gap_rows,
    build_onboarding_journey_and_team_setup,
    build_onboarding_timing,
    build_peer_org_dna_distribution,
)
from app.features.hatch_admin.org_section_analytics import (
    get_crm_integrations_analytics,
    get_module_attempts_to_pass,
    get_module_time_spent,
    get_objection_practice_breakdown,
    get_org_windowed_call_scores,
    get_rep_score_trends,
    get_training_hub_skill_samples,
    get_voice_live_analytics,
)
from app.features.hatch_admin.voice_analytics_computed import build_voice_summary
from app.models.company_dna import CompanyDna
from app.models.hatch_courses import HatchCourse
from app.models.organization_onboarding import OrganizationOnboarding
from app.models.organizations import Organization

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

    @staticmethod
    def _learner_user_ids(organization_id: UUID, viewer_id: UUID, viewer_role: str) -> set[UUID]:
        with get_db_session() as db:
            return resolve_monitored_learner_user_ids(db, organization_id, viewer_id, viewer_role)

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
        window = resolve_analytics_window(range_days, start_date, end_date)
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
            with get_db_session() as db:
                reps, heatmap = filter_overview_reps_and_heatmap_by_team_scope(
                    db, organization_id, team_id, reps, heatmap
                )
        learner_ids = self._learner_user_ids(organization_id, user_id, role)
        if team_id and team_id != "all":
            with get_db_session() as db:
                learner_ids = narrow_learner_ids_to_team_scope(
                    db, organization_id, team_id, learner_ids
                )
        windowed_avg, windowed_by_rep = get_org_windowed_call_scores(
            organization_id, window.start_dt, window.end_dt, learner_ids
        )
        objection_samples = get_objection_practice_breakdown(
            organization_id, window.start_dt, window.end_dt, learner_ids
        )
        hub_skill_samples = get_training_hub_skill_samples(
            organization_id, window.start_dt, window.end_dt, learner_ids
        )
        brief = build_manager_brief(
            reps,
            heatmap,
            period_days=window.days,
            period_caption=period_metrics_caption(window),
            windowed_call_avg=windowed_avg,
            windowed_call_by_rep=windowed_by_rep,
            objection_samples=objection_samples,
            hub_skill_samples=hub_skill_samples,
        )
        trends = get_rep_score_trends(organization_id, window.start_dt, window.end_dt, learner_ids)
        return brief.model_copy(update={"rep_trends": trends})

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
                with get_db_session() as db:
                    reps, heatmap = filter_overview_reps_and_heatmap_by_team_scope(
                        db, organization_id, team_id, reps, heatmap
                    )
            learner_ids = self._learner_user_ids(organization_id, user_id, role)
            if team_id and team_id != "all":
                with get_db_session() as db:
                    learner_ids = narrow_learner_ids_to_team_scope(
                        db, organization_id, team_id, learner_ids
                    )
            windowed_avg, windowed_by_rep = get_org_windowed_call_scores(
                organization_id, window.start_dt, window.end_dt, learner_ids
            )
            return build_team_insights(
                reps,
                heatmap,
                period,
                period_days=window.days,
                windowed_call_avg=windowed_avg,
                windowed_call_by_rep=windowed_by_rep,
            )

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
            learner_ids = self._learner_user_ids(organization_id, user_id, role)
            voice = get_voice_live_analytics(
                organization_id,
                range_days=range_days,
                start_date=start_date,
                end_date=end_date,
                learner_user_ids=learner_ids,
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
        team_id: Optional[str] = None,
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
        selected: Optional[str] = None
        if course_id and course_id not in ("all", "_all"):
            selected = course_id

        if team_id and team_id != "all":
            with get_db_session() as db:
                reps, heatmap = filter_overview_reps_and_heatmap_by_team_scope(
                    db, organization_id, team_id, reps, heatmap
                )
        elif selected:
            heatmap = filter_heatmap_by_course(heatmap, selected)
            reps = filter_reps_by_course(reps, selected)

        learner_ids = self._learner_user_ids(organization_id, user_id, role)
        if team_id and team_id != "all":
            with get_db_session() as db:
                learner_ids = narrow_learner_ids_to_team_scope(
                    db, organization_id, team_id, learner_ids
                )
        course_uuid = _parse_course_uuid(selected) if selected else None
        time_data = get_module_time_spent(
            organization_id,
            course_id=course_uuid,
            start_dt=window.start_dt,
            end_dt=window.end_dt,
            learner_user_ids=learner_ids,
        )
        attempts_data = get_module_attempts_to_pass(
            organization_id,
            course_id=course_uuid,
            start_dt=window.start_dt,
            end_dt=window.end_dt,
            learner_user_ids=learner_ids,
        )

        summary = build_course_summary(heatmap, reps)
        lessons = build_lesson_cards(heatmap, time_data, attempts_data)
        rep_rows = build_rep_course_rows(heatmap, reps)
        insight = build_courses_insights(heatmap, summary.course_title)
        dropoff = build_dropoff_by_module(heatmap)
        outliers = build_time_outliers(lessons, time_data)

        return CoursesSectionResponse(
            courses=courses,
            summary=summary,
            lessons=lessons,
            rep_rows=rep_rows,
            section_insight=insight,
            range_days=window.days,
            dropoff_by_module=dropoff,
            time_outliers=outliers,
        )

    def get_onboarding_section(
        self,
        organization_id: UUID,
        *,
        role: Optional[str] = None,
    ) -> OnboardingSectionResponse:
        gaps, readiness = self._load_onboarding_payload(organization_id)
        summary = build_dna_summary(gaps, readiness)
        areas = build_area_rows(gaps)
        gap_rows = build_gap_rows(gaps)
        insight = build_onboarding_insights(gaps, readiness)
        dna_health_distribution = build_dna_health_distribution(areas)

        peer_scores: list[int] = []
        completed_durations: list[int] = []
        platform_scope = (role or "").lower() == "superadmin"

        current_days: Optional[int] = None
        current_completed = False
        current_status = "not_started"
        journey = None
        team_setup = None
        dna_quality = None
        dna_coverage = None
        dna_freshness = None
        dna_performance = None

        with get_db_session() as db:
            now = datetime.now(timezone.utc)
            ob = (
                db.query(OrganizationOnboarding)
                .filter(OrganizationOnboarding.organization_id == organization_id)
                .order_by(OrganizationOnboarding.created_at.asc())
                .first()
            )
            org_row = db.query(Organization).filter(Organization.id == organization_id).first()
            start_at = None
            if ob and ob.created_at:
                start_at = ob.created_at
            elif org_row and org_row.created_at:
                start_at = org_row.created_at

            if start_at:
                if start_at.tzinfo is None:
                    start_at = start_at.replace(tzinfo=timezone.utc)
                if ob and ob.completed and ob.completed_at:
                    end_at = ob.completed_at
                    if end_at.tzinfo is None:
                        end_at = end_at.replace(tzinfo=timezone.utc)
                    current_days = max(0, int((end_at - start_at).total_seconds() // 86400))
                    current_completed = True
                    current_status = "completed"
                    completed_durations.append(current_days)
                elif summary.org_ready:
                    # Workspace-ready via DNA + curriculum without organization_onboarding.completed
                    current_days = max(0, int((now - start_at).total_seconds() // 86400))
                    current_completed = True
                    current_status = "completed"
                    completed_durations.append(current_days)
                else:
                    current_days = max(0, int((now - start_at).total_seconds() // 86400))
                    current_status = "in_progress"

            if platform_scope:
                dna_rows = db.query(CompanyDna.health_scores).all()
                for (hs,) in dna_rows:
                    if isinstance(hs, dict) and hs.get("overall") is not None:
                        try:
                            peer_scores.append(int(round(float(hs.get("overall") or 0))))
                        except (TypeError, ValueError):
                            continue
                for row in db.query(OrganizationOnboarding).filter(
                    OrganizationOnboarding.completed.is_(True),
                    OrganizationOnboarding.completed_at.isnot(None),
                    OrganizationOnboarding.created_at.isnot(None),
                ):
                    try:
                        s = row.created_at
                        e = row.completed_at
                        if s.tzinfo is None:
                            s = s.replace(tzinfo=timezone.utc)
                        if e.tzinfo is None:
                            e = e.replace(tzinfo=timezone.utc)
                        completed_durations.append(max(0, int((e - s).total_seconds() // 86400)))
                    except Exception:
                        continue

            dna_row = (
                db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            )
            dna_source = None
            if dna_row is not None:
                try:
                    wire = _dna_to_wire(dna_row, db=db)
                    dna_source = infer_dna_upload_source(wire, dna_row.ai_insights)
                    completeness = {
                        "product": 0,
                        "objections": 0,
                        "icp": 0,
                        "competitors": 0,
                        "pricing": 0,
                    }
                    if isinstance(dna_row.health_scores, dict):
                        for k in completeness:
                            try:
                                completeness[k] = int(dna_row.health_scores.get(k) or 0)
                            except (TypeError, ValueError):
                                completeness[k] = 0
                    for a in areas:
                        completeness[a.key] = int(a.score or 0)
                    dna_quality = score_dna_quality(wire, completeness)
                    dna_coverage = build_dna_coverage(db, organization_id, wire)
                    dna_freshness = build_dna_freshness(
                        wire,
                        dna_row.updated_at,
                        dna_row.dna_built_at,
                        dna_row.ai_insights,
                    )
                    dna_performance = build_dna_performance(db, organization_id, dna_quality)
                except Exception:
                    pass

            journey, team_setup = build_onboarding_journey_and_team_setup(
                db,
                organization_id,
                overall_pct=summary.overall_pct,
                dna_threshold=summary.dna_threshold,
                dna_source=dna_source,
            )

        peer_dist = (
            build_peer_org_dna_distribution(peer_scores) if platform_scope and peer_scores else []
        )
        timing = build_onboarding_timing(
            current_org_days=current_days,
            current_org_completed=current_completed,
            current_org_status=current_status,
            completed_durations_days=completed_durations,
            scope="platform" if platform_scope else "current_org",
        )

        return OnboardingSectionResponse(
            gaps=gaps,
            readiness=readiness,
            summary=summary,
            areas=areas,
            gap_rows=gap_rows,
            section_insight=insight,
            dna_health_distribution=dna_health_distribution,
            peer_org_dna_distribution=peer_dist,
            onboarding_timing=timing,
            journey=journey,
            team_setup=team_setup,
            dna_quality=dna_quality,
            dna_coverage=dna_coverage,
            dna_freshness=dna_freshness,
            dna_performance=dna_performance,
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
        organization_id: UUID,
        viewer_id: UUID,
        viewer_role: str,
        reps,
        heatmap,
        period_caption: str,
        period_days: int,
        start_dt,
        end_dt,
    ):
        from app.features.hatch_admin.monitoring_schemas import TeamAnalyticsResponse

        if not isinstance(response, TeamAnalyticsResponse):
            return response
        learner_ids = self._learner_user_ids(organization_id, viewer_id, viewer_role)
        windowed_avg, windowed_by_rep = get_org_windowed_call_scores(
            organization_id, start_dt, end_dt, learner_ids
        )
        objection_samples = get_objection_practice_breakdown(
            organization_id, start_dt, end_dt, learner_ids
        )
        hub_skill_samples = get_training_hub_skill_samples(
            organization_id, start_dt, end_dt, learner_ids
        )
        brief = build_manager_brief(
            reps,
            heatmap,
            period_days=period_days,
            period_caption=period_caption,
            windowed_call_avg=windowed_avg,
            windowed_call_by_rep=windowed_by_rep,
            objection_samples=objection_samples,
            hub_skill_samples=hub_skill_samples,
        )
        trends = get_rep_score_trends(organization_id, start_dt, end_dt, learner_ids)
        brief = brief.model_copy(update={"rep_trends": trends})
        return response.model_copy(
            update={
                "manager_brief": brief,
                "section_insight": build_team_insights(
                    reps,
                    heatmap,
                    period_caption,
                    period_days=period_days,
                    windowed_call_avg=windowed_avg,
                    windowed_call_by_rep=windowed_by_rep,
                ),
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
