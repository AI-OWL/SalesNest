"""
Hatch Admin Service - Business logic for Hatch configuration
"""

import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Any, List, Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError

from app.database import get_db_session
from app.features.hatch_learning.data import HatchLearningData
from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.team_invitations import TeamInvitation

from .schemas import (
    ChecklistResponse,
    CompanyDnaResponse,
    ContentBlockPreview,
    CoursePreviewResponse,
    CourseSummary,
    DashboardResponse,
    EnhancedDashboardResponse,
    HatchConfigResponse,
    ModulePreview,
    TeamStats,
)

logger = logging.getLogger(__name__)

# Setup wizard: training structure + course only. Company Information, deal insights, invites live
# under Program administration (separate nav / routes).
CHECKLIST_ITEMS = [
    {
        "key": "training_config",
        "label": "Configure Training",
        "order": 1,
        "route": "/hatch/setup/configure",
    },
    {
        "key": "generate_curriculum",
        "label": "Create Course",
        "order": 2,
        "route": "/hatch/setup/course",
    },
]


class HatchAdminService:
    # --- Company Information ---

    @staticmethod
    def _get_or_create_hatch_config(db, organization_id: UUID) -> HatchConfig:
        """Load existing HatchConfig or insert; handles concurrent creation (e.g. deep_enrich + checklist)."""
        config = (
            db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        )
        if config:
            return config
        config = HatchConfig(organization_id=organization_id)
        db.add(config)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            config = (
                db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
            )
            if not config:
                raise
        return config

    @staticmethod
    def _primary_org_profile(db, organization_id: UUID) -> Optional[Profile]:
        profiles = db.query(Profile).filter(Profile.organization_id == organization_id).all()
        if not profiles:
            return None
        for role in ("admin",):
            match = next((p for p in profiles if p.role == role), None)
            if match:
                return match
        return profiles[0]

    @staticmethod
    def _parse_prospect_roles_from_onboarding(raw: Any) -> Optional[List[str]]:
        if raw is None:
            return None
        if isinstance(raw, list):
            out = [str(x).strip() for x in raw if str(x).strip()]
            return out or None
        if isinstance(raw, str):
            parts = re.split(r"[,;\n]+", raw)
            out = [p.strip() for p in parts if p.strip()]
            return out or None
        return None

    def _prefill_company_dna_response(
        self,
        organization_id: UUID,
        org: Organization,
        profile: Optional[Profile],
    ) -> CompanyDnaResponse:
        od: dict = (
            profile.onboarding_data if profile and isinstance(profile.onboarding_data, dict) else {}
        )

        team_size = od.get("team_size")
        if team_size is not None:
            company_size = str(team_size).strip() or None
        elif org.team_size is not None:
            company_size = str(org.team_size)
        else:
            company_size = None

        raw_site = od.get("company_website")
        if raw_site is not None and str(raw_site).strip():
            company_website = str(raw_site).strip()
        else:
            company_website = None

        desc = (org.what_selling or "").strip()
        company_description = desc or None

        prospect_roles = self._parse_prospect_roles_from_onboarding(od.get("who_you_sell_to"))

        now = datetime.now(timezone.utc)
        return CompanyDnaResponse(
            id=uuid.uuid4(),
            organization_id=organization_id,
            company_name=org.name or "",
            industry=org.industry,
            company_size=company_size,
            company_one_pager=None,
            company_description=company_description,
            company_website=company_website,
            prospect_roles=prospect_roles,
            icp_description=None,
            prospect_company_size_range=None,
            sales_methodology=None,
            ai_generated_objections=None,
            ai_insights=None,
            created_at=now,
            updated_at=now,
            is_prefilled=True,
        )

    def get_company_dna(self, organization_id: UUID) -> Optional[CompanyDnaResponse]:
        with get_db_session() as db:
            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if dna:
                return CompanyDnaResponse.model_validate(dna)
            org = db.query(Organization).filter(Organization.id == organization_id).first()
            if not org:
                return None
            profile = self._primary_org_profile(db, organization_id)
            return self._prefill_company_dna_response(organization_id, org, profile)

    def upsert_company_dna(self, organization_id: UUID, data: dict) -> CompanyDnaResponse:
        with get_db_session() as db:
            existing = (
                db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            )

            if existing:
                for key, value in data.items():
                    if value is not None:
                        setattr(existing, key, value)
                db.flush()
                return CompanyDnaResponse.model_validate(existing)
            else:
                org = db.query(Organization).filter(Organization.id == organization_id).first()
                dna = CompanyDna(
                    organization_id=organization_id,
                    company_name=data.get("company_name") or (org.name if org else ""),
                    industry=data.get("industry") or (org.industry if org else None),
                    **{
                        k: v
                        for k, v in data.items()
                        if k not in ("company_name", "industry") and v is not None
                    },
                )
                db.add(dna)
                db.flush()
                return CompanyDnaResponse.model_validate(dna)

    def update_dna_ai_fields(
        self, organization_id: UUID, objections: list, insights: dict
    ) -> CompanyDnaResponse:
        with get_db_session() as db:
            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if not dna:
                raise ValueError("Company Information not found. Create it first.")
            dna.ai_generated_objections = objections
            dna.ai_insights = insights
            db.flush()
            return CompanyDnaResponse.model_validate(dna)

    def get_dna_data_for_ai(self, organization_id: UUID) -> Optional[dict]:
        """Return raw DNA fields as dict for the AI generator."""
        with get_db_session() as db:
            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if not dna:
                return None
            return {
                "company_name": dna.company_name,
                "industry": dna.industry,
                "company_size": dna.company_size,
                "company_description": dna.company_description,
                "company_one_pager": dna.company_one_pager,
                "company_website": dna.company_website,
                "prospect_roles": dna.prospect_roles,
                "icp_description": dna.icp_description,
                "prospect_company_size_range": dna.prospect_company_size_range,
                "sales_methodology": dna.sales_methodology,
            }

    # --- Hatch Config ---

    def get_or_create_config(self, organization_id: UUID) -> HatchConfigResponse:
        with get_db_session() as db:
            config = self._get_or_create_hatch_config(db, organization_id)
            return HatchConfigResponse.model_validate(config)

    def update_config(self, organization_id: UUID, data: dict) -> HatchConfigResponse:
        with get_db_session() as db:
            config = self._get_or_create_hatch_config(db, organization_id)

            for key, value in data.items():
                if value is not None and hasattr(config, key):
                    setattr(config, key, value)
            db.flush()
            return HatchConfigResponse.model_validate(config)

    # --- Curriculum Generation ---

    def mark_curriculum_generated(self, organization_id: UUID) -> None:
        """Mark curriculum as generated. Called after prerequisite checks pass."""
        with get_db_session() as db:
            config = (
                db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
            )
            if not config:
                raise ValueError("Hatch config not found")
            config.curriculum_generated = True
            db.flush()

    def check_curriculum_prerequisites(self, organization_id: UUID) -> Optional[str]:
        """Return error message if prerequisites not met, None if OK."""
        with get_db_session() as db:
            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if not dna:
                return "Complete Company Information first"

            config = (
                db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
            )
            if not config:
                return "Complete Company Information first"
            if not self._is_company_dna_step_complete(dna, config):
                return "Complete Company Information first"
            return None

    # --- Checklist Progress ---

    def compute_checklist_progress(self, organization_id: UUID) -> dict:
        """Recompute checklist progress from actual data."""
        with get_db_session() as db:
            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            config = self._get_or_create_hatch_config(db, organization_id)

            # Check if a course exists (with at least one module = scaffolding approved)
            course = (
                db.query(HatchCourse)
                .filter(HatchCourse.organization_id == organization_id)
                .filter(HatchCourse.is_active == True)
                .first()
            )
            has_course = (
                course is not None
                and (
                    db.query(func.count(HatchModule.id))
                    .filter(HatchModule.course_id == course.id)
                    .scalar()
                    or 0
                )
                > 0
            )

            # Check if any team invitations have been sent (pending or accepted)
            invitation_count = (
                db.query(func.count(TeamInvitation.id))
                .filter(TeamInvitation.organization_id == organization_id)
                .filter(TeamInvitation.status.in_(["pending", "accepted"]))
                .scalar()
            )
            has_invites = invitation_count > 0

            progress = {
                "company_dna": self._is_company_dna_step_complete(dna, config),
                "training_config": (
                    self._is_completion_rules_complete(config)
                    and self._is_training_structure_complete(config)
                ),
                "generate_curriculum": has_course or config.curriculum_generated,
                "invite_new_hires": has_invites,
            }

            # Avoid a write+flush on every dashboard poll when nothing changed.
            prev = config.setup_checklist_progress or {}
            setup_completed = bool(
                progress.get("training_config", False)
                and progress.get("generate_curriculum", False)
            )
            if prev != progress or bool(config.setup_completed) != setup_completed:
                config.setup_checklist_progress = progress
                config.setup_completed = setup_completed
                db.flush()

            return progress

    def get_checklist(self, organization_id: UUID) -> ChecklistResponse:
        progress = self.compute_checklist_progress(organization_id)
        items = []
        for item_def in CHECKLIST_ITEMS:
            items.append(
                {
                    "key": item_def["key"],
                    "label": item_def["label"],
                    "completed": progress.get(item_def["key"], False),
                    "order": item_def["order"],
                    "route": item_def["route"],
                }
            )
        completed_count = sum(1 for i in items if i["completed"])
        return ChecklistResponse(
            items=items,
            completed_count=completed_count,
            total_count=len(items),
            all_completed=completed_count == len(items),
        )

    # --- Dashboard ---

    def get_dashboard(self, organization_id: UUID) -> DashboardResponse:
        checklist = self.get_checklist(organization_id)

        with get_db_session() as db:
            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            config = (
                db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
            )
            org = db.query(Organization).filter(Organization.id == organization_id).first()

            from app.features.company_dna.org_display_name import resolve_organization_display_name

            organization_label = resolve_organization_display_name(
                db, organization_id, org=org, dna=dna
            )

            invited_count = (
                db.query(func.count(TeamInvitation.id))
                .filter(TeamInvitation.organization_id == organization_id)
                .scalar()
                or 0
            )

            return DashboardResponse(
                checklist=checklist,
                organization_name=organization_label,
                has_company_dna=dna is not None,
                has_hatch_config=config is not None,
                invited_count=invited_count,
                setup_completed=config.setup_completed if config else False,
            )

    def get_enhanced_dashboard(
        self, organization_id: UUID, viewer_user_id: Optional[UUID] = None
    ) -> EnhancedDashboardResponse:
        """Get dashboard data with team stats and course summary."""
        checklist = self.get_checklist(organization_id)

        with get_db_session() as db:
            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            config = (
                db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
            )
            org = db.query(Organization).filter(Organization.id == organization_id).first()

            from app.features.company_dna.org_display_name import resolve_organization_display_name

            organization_label = resolve_organization_display_name(
                db, organization_id, org=org, dna=dna
            )

            # Prefer new-hire Sales Ramp program for admin dashboard
            course = (
                db.query(HatchCourse)
                .filter(
                    HatchCourse.organization_id == organization_id,
                    HatchCourse.library_audience == "new_hire",
                )
                .order_by(HatchCourse.updated_at.desc())
                .first()
            )
            if not course:
                course = (
                    db.query(HatchCourse)
                    .filter(
                        HatchCourse.organization_id == organization_id,
                        HatchCourse.is_active == True,
                    )
                    .order_by(HatchCourse.updated_at.desc())
                    .first()
                )

            course_summary = CourseSummary()
            if course:
                module_count = (
                    db.query(func.count(HatchModule.id))
                    .filter(HatchModule.course_id == course.id)
                    .scalar()
                    or 0
                )
                has_content = (
                    db.query(HatchModuleContentBlock.id)
                    .join(HatchModule, HatchModuleContentBlock.module_id == HatchModule.id)
                    .filter(HatchModule.course_id == course.id)
                    .limit(1)
                    .first()
                    is not None
                )
                course_summary = CourseSummary(
                    id=course.id,
                    title=course.title,
                    status=course.status,
                    module_count=int(module_count),
                    has_content=has_content,
                )

            # Get team stats from enrollments
            team_stats = TeamStats()
            if course:
                enrollments = (
                    db.query(HatchEnrollment).filter(HatchEnrollment.course_id == course.id).all()
                )

                total_enrolled = len(enrollments)
                in_progress = sum(1 for e in enrollments if e.status == "in_progress")
                completed = sum(1 for e in enrollments if e.status == "completed")
                graduated = sum(1 for e in enrollments if e.status == "graduated")

                # Average progress: one grouped query instead of N per enrollment
                avg_progress = 0.0
                if total_enrolled > 0:
                    total_modules = (
                        db.query(func.count(HatchModule.id))
                        .filter(HatchModule.course_id == course.id)
                        .scalar()
                        or 0
                    )
                    if total_modules > 0:
                        enrollment_ids = [e.id for e in enrollments]
                        rows = (
                            db.query(
                                HatchModuleProgress.enrollment_id,
                                func.count(HatchModuleProgress.id),
                            )
                            .filter(
                                HatchModuleProgress.enrollment_id.in_(enrollment_ids),
                                HatchModuleProgress.status == "completed",
                            )
                            .group_by(HatchModuleProgress.enrollment_id)
                            .all()
                        )
                        completed_map = {row[0]: int(row[1]) for row in rows}
                        progress_sum = sum(
                            (completed_map.get(e.id, 0) / total_modules) * 100 for e in enrollments
                        )
                        avg_progress = progress_sum / total_enrolled

                team_stats = TeamStats(
                    total_enrolled=total_enrolled,
                    in_progress=in_progress,
                    completed=completed,
                    graduated=graduated,
                    avg_progress_percent=round(avg_progress, 1),
                )

            invited_count = (
                db.query(func.count(TeamInvitation.id))
                .filter(TeamInvitation.organization_id == organization_id)
                .scalar()
                or 0
            )

            dna_overall_pct = 0
            dna_industry = None
            if dna:
                hs = dna.health_scores if isinstance(dna.health_scores, dict) else {}
                try:
                    dna_overall_pct = int(round(float(hs.get("overall", 0) or 0)))
                except (TypeError, ValueError):
                    dna_overall_pct = 0
                dna_industry = (dna.industry or "").strip() or None

            # Keep admin dashboard DNA % aligned with onboarding display (signed-in admin).
            admin_profile = None
            if viewer_user_id is not None:
                admin_profile = db.query(Profile).filter(Profile.id == viewer_user_id).first()
            if admin_profile is None or admin_profile.organization_id != organization_id:
                from app.features.auth.role_model import LEGACY_ADMIN_ROLES

                admin_profile = (
                    db.query(Profile)
                    .filter(
                        Profile.organization_id == organization_id,
                        func.lower(Profile.role).in_(LEGACY_ADMIN_ROLES),
                    )
                    .order_by(Profile.updated_at.desc())
                    .first()
                )
            if admin_profile and isinstance(admin_profile.onboarding_data, dict):
                od = admin_profile.onboarding_data
                for key in ("display_dna_pct",):
                    val = od.get(key)
                    if isinstance(val, (int, float)):
                        dna_overall_pct = max(dna_overall_pct, int(round(float(val))))
                gap = od.get("gap_report")
                if isinstance(gap, dict):
                    gap_pct = gap.get("dna_pct")
                    if isinstance(gap_pct, (int, float)):
                        dna_overall_pct = max(dna_overall_pct, int(round(float(gap_pct))))
            dna_overall_pct = min(100, max(0, dna_overall_pct))

            try:
                from hatch.new_hire_program.service import build_new_hire_course_title

                new_hire_course_title = build_new_hire_course_title(organization_id)
            except Exception:  # noqa: BLE001
                org_label = (org.name if org else "").strip() or "client"
                slug = re.sub(r"[^\w\-]+", "_", org_label.lower()).strip("_")[:48] or "client"
                new_hire_course_title = f"{slug}_new_hire"

            return EnhancedDashboardResponse(
                checklist=checklist,
                organization_name=organization_label,
                has_company_dna=dna is not None,
                has_hatch_config=config is not None,
                invited_count=invited_count,
                setup_completed=config.setup_completed if config else False,
                team_stats=team_stats,
                course_summary=course_summary,
                dna_overall_pct=dna_overall_pct,
                dna_industry=dna_industry,
                new_hire_module_target=13,
                new_hire_course_title=new_hire_course_title,
            )

    # --- Course Preview ---

    def get_course_preview(self, organization_id: UUID) -> Optional[CoursePreviewResponse]:
        """Get active course with all modules and content blocks for admin preview."""
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .filter(HatchCourse.organization_id == organization_id)
                .filter(HatchCourse.is_active == True)
                .first()
            )

            if not course:
                return None

            # Build module previews with content blocks
            modules = []
            for module in sorted(course.modules, key=lambda m: m.order_index):
                content_blocks = [
                    ContentBlockPreview(
                        id=block.id,
                        block_type=block.block_type,
                        order_index=block.order_index,
                        title=block.title,
                        content=block.content,
                    )
                    for block in sorted(module.content_blocks, key=lambda b: b.order_index)
                ]

                modules.append(
                    ModulePreview(
                        id=module.id,
                        title=module.title,
                        description=module.description,
                        order_index=module.order_index,
                        is_required=module.is_required,
                        has_milestone_call=module.has_milestone_call,
                        has_assessment_quiz=module.has_assessment_quiz,
                        milestone_call_config=module.milestone_call_config,
                        assessment_quiz_config=module.assessment_quiz_config,
                        content_blocks=content_blocks,
                    )
                )

            return CoursePreviewResponse(
                id=course.id,
                title=course.title,
                description=course.description,
                status=course.status,
                version=str(course.version),
                is_active=course.is_active,
                module_count=len(modules),
                modules=modules,
                created_at=course.created_at,
                updated_at=course.updated_at,
            )

    # --- Validation Helpers ---

    @staticmethod
    def _is_dna_complete(dna: Optional[CompanyDna]) -> bool:
        if not dna:
            return False
        return bool(
            dna.company_name
            and dna.industry
            and dna.icp_description
            and dna.prospect_roles
            and len(dna.prospect_roles) > 0
        )

    @staticmethod
    def _is_product_context_complete(config: HatchConfig) -> bool:
        return bool(config.product_description and config.core_value_proposition)

    @staticmethod
    def _is_company_dna_step_complete(dna: Optional[CompanyDna], config: HatchConfig) -> bool:
        """
        Company Information setup now includes product/value props (saved to HatchConfig).
        The checklist "Define Company Information" is complete when core DNA and product fields are filled.
        """
        if not dna or not config:
            return False
        if not HatchAdminService._is_dna_complete(dna):
            return False
        return HatchAdminService._is_product_context_complete(config)

    @staticmethod
    def _is_completion_rules_complete(config: HatchConfig) -> bool:
        return config.must_complete_all_modules is not None

    @staticmethod
    def _is_training_structure_complete(config: HatchConfig) -> bool:
        return bool(config.training_duration)

    # --- Dev Tools ---

    def dev_reset_full(self, organization_id: UUID, include_company_dna: bool = False) -> dict:
        """
        DEV ONLY: Reset all Hatch admin setup.
        - Delete active course (cascades to modules, enrollments, progress)
        - Reset hatch_config fields to defaults
        - Optionally delete company_dna record
        - Reset all org members' hatch_required to False
        """
        with get_db_session() as db:
            # Delete active course (FK cascades handle modules, enrollments, progress)
            active_course = (
                db.query(HatchCourse)
                .filter(HatchCourse.organization_id == organization_id)
                .filter(HatchCourse.is_active == True)
                .first()
            )
            if active_course:
                db.delete(active_course)

            # Reset hatch_config
            config = (
                db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
            )
            if config:
                config.product_description = None
                config.core_value_proposition = None
                config.common_objections = None
                config.common_buying_scenarios = None
                config.training_duration = None
                config.min_ai_calls = 5
                config.min_passing_score = 80
                config.must_complete_all_modules = None
                config.can_skip_optional = None
                config.can_retry_failed = None
                config.curriculum_generated = False
                config.setup_completed = False
                config.setup_checklist_progress = {}

            # Optionally delete company_dna
            if include_company_dna:
                dna = (
                    db.query(CompanyDna)
                    .filter(CompanyDna.organization_id == organization_id)
                    .first()
                )
                if dna:
                    db.delete(dna)

            # Reset hatch_required for all org members
            db.query(Profile).filter(Profile.organization_id == organization_id).update(
                {"hatch_required": False}
            )

            db.flush()

        return {
            "success": True,
            "message": f"Full reset complete{' (including Company Information)' if include_company_dna else ''}",
        }

    def dev_reset_curriculum(self, organization_id: UUID) -> dict:
        """
        DEV ONLY: Archive existing course and reset curriculum step.
        Allows creating a new course without losing Company Information and sales outcomes.
        """
        with get_db_session() as db:
            # Archive existing active course
            active_course = (
                db.query(HatchCourse)
                .filter(HatchCourse.organization_id == organization_id)
                .filter(HatchCourse.is_active == True)
                .first()
            )
            if active_course:
                active_course.is_active = False
                active_course.status = "archived"

            # Reset curriculum_generated flag
            config = (
                db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
            )
            if config:
                config.curriculum_generated = False
                # Update checklist progress to mark curriculum step incomplete
                if config.setup_checklist_progress:
                    config.setup_checklist_progress["generate_curriculum"] = False
                config.setup_completed = False

            db.flush()

        return {
            "success": True,
            "message": "Course archived. You can now create a new course.",
        }

    def dev_self_enroll(
        self, user_id: UUID, organization_id: UUID, course_id: str = None
    ) -> Optional[dict]:
        """
        DEV ONLY: Enroll the current admin user in a specific course
        so they can test the learning experience.
        """
        with get_db_session() as db:
            # Find specified course or fall back to active/published
            if course_id:
                course = (
                    db.query(HatchCourse)
                    .filter(HatchCourse.id == course_id)
                    .filter(HatchCourse.organization_id == organization_id)
                    .first()
                )
            else:
                course = (
                    db.query(HatchCourse)
                    .filter(HatchCourse.organization_id == organization_id)
                    .filter((HatchCourse.is_active == True) | (HatchCourse.status == "published"))
                    .order_by(HatchCourse.created_at.desc())
                    .first()
                )
            if not course:
                return None

            # Unique (user_id, course_id): reuse / reactivate — never insert a second row.
            existing = (
                db.query(HatchEnrollment)
                .filter(
                    HatchEnrollment.user_id == user_id,
                    HatchEnrollment.course_id == course.id,
                )
                .order_by(HatchEnrollment.updated_at.desc())
                .first()
            )
            if existing:
                if existing.status in ("enrolled", "in_progress"):
                    return {
                        "success": True,
                        "message": "Already enrolled in this course",
                        "enrollment_id": str(existing.id),
                        "course_id": str(course.id),
                        "course_title": course.title,
                    }
                if existing.status == "completed":
                    return {
                        "success": True,
                        "message": "Course already marked completed for this learner",
                        "enrollment_id": str(existing.id),
                        "course_id": str(course.id),
                        "course_title": course.title,
                    }
                # Graduated (or other non-active): reopen in place — same as bulk admin enroll.
                HatchLearningData(db).reactivate_enrollment(
                    existing, course_version=str(course.version)
                )
                return {
                    "success": True,
                    "message": (
                        f"Re-opened enrollment in '{course.title}'"
                        + (
                            " (already complete — ready to graduate)"
                            if existing.status == "completed"
                            else ""
                        )
                    ),
                    "enrollment_id": str(existing.id),
                    "course_id": str(course.id),
                    "course_title": course.title,
                }

            # Create enrollment (does not alter other courses — multiple may be active)
            learning = HatchLearningData(db)
            enrollment, created = learning.try_create_enrollment(
                user_id=user_id,
                organization_id=organization_id,
                course_id=course.id,
                course_version=str(course.version),
            )
            if not created:
                # Concurrent enroll won the insert; treat like the existing-row branch.
                if enrollment.status in ("enrolled", "in_progress"):
                    return {
                        "success": True,
                        "message": "Already enrolled in this course",
                        "enrollment_id": str(enrollment.id),
                        "course_id": str(course.id),
                        "course_title": course.title,
                    }
                if enrollment.status == "completed":
                    return {
                        "success": True,
                        "message": "Course already marked completed for this learner",
                        "enrollment_id": str(enrollment.id),
                        "course_id": str(course.id),
                        "course_title": course.title,
                    }
                learning.reactivate_enrollment(enrollment, course_version=str(course.version))
                return {
                    "success": True,
                    "message": (
                        f"Re-opened enrollment in '{course.title}'"
                        + (
                            " (already complete — ready to graduate)"
                            if enrollment.status == "completed"
                            else ""
                        )
                    ),
                    "enrollment_id": str(enrollment.id),
                    "course_id": str(course.id),
                    "course_title": course.title,
                }

            return {
                "success": True,
                "message": f"Enrolled in '{course.title}'",
                "enrollment_id": str(enrollment.id),
                "course_id": str(course.id),
                "course_title": course.title,
            }

    def enroll_profiles_in_hatch_course(
        self,
        organization_id: UUID,
        course_id: UUID,
        profile_ids: List[UUID],
    ) -> Optional[dict]:
        """
        Admin: enroll org profiles in a specific Hatch course.

        Creates or reactivates `HatchEnrollment` rows keyed by (user_id/profile_id, course_id).
        Does not change enrollments on other courses — learners may have multiple courses
        enrolled / in progress at once.
        """
        results: List[dict] = []
        now = datetime.now(timezone.utc)

        with get_db_session() as db:
            from app.features.invitations.service import (
                auto_accept_pending_email_invite_for_user,
                sync_pending_invites_for_joined_members,
            )
            from app.features.settings.profile_email import resolve_profile_email

            sync_pending_invites_for_joined_members(db, organization_id)
            db.flush()

            course = (
                db.query(HatchCourse)
                .filter(
                    HatchCourse.id == course_id,
                    HatchCourse.organization_id == organization_id,
                )
                .first()
            )
            if not course:
                return None
            if getattr(course, "status", None) == "archived":
                return {
                    "error": "archived",
                    "course_id": str(course.id),
                    "course_title": course.title or "Course",
                    "results": [],
                }

            cv = str(course.version)

            for pid in profile_ids:
                profile = (
                    db.query(Profile)
                    .filter(Profile.id == pid, Profile.organization_id == organization_id)
                    .first()
                )
                if not profile:
                    candidate = db.query(Profile).filter(Profile.id == pid).first()
                    if candidate:
                        invite_email = resolve_profile_email(db, candidate)
                        if auto_accept_pending_email_invite_for_user(
                            db,
                            candidate.id,
                            jwt_email=invite_email or None,
                        ):
                            profile = (
                                db.query(Profile)
                                .filter(
                                    Profile.id == pid,
                                    Profile.organization_id == organization_id,
                                )
                                .first()
                            )
                if not profile:
                    results.append(
                        {
                            "profile_id": str(pid),
                            "outcome": "invalid_profile",
                            "enrollment_id": None,
                            "detail": "Profile not in organization",
                        }
                    )
                    continue

                rows = (
                    db.query(HatchEnrollment)
                    .filter(
                        HatchEnrollment.user_id == profile.id,
                        HatchEnrollment.course_id == course.id,
                    )
                    .order_by(HatchEnrollment.updated_at.desc())
                    .all()
                )

                if any(r.status in ("enrolled", "in_progress") for r in rows):
                    row = next(r for r in rows if r.status in ("enrolled", "in_progress"))
                    results.append(
                        {
                            "profile_id": str(profile.id),
                            "outcome": "already_active",
                            "enrollment_id": str(row.id),
                            "detail": "Already enrolled in this course",
                        }
                    )
                    continue

                if any(r.status == "completed" for r in rows):
                    row = next(r for r in rows if r.status == "completed")
                    results.append(
                        {
                            "profile_id": str(profile.id),
                            "outcome": "already_completed",
                            "enrollment_id": str(row.id),
                            "detail": "Course already marked completed for this learner",
                        }
                    )
                    continue

                graduated = [r for r in rows if r.status == "graduated"]
                if graduated:
                    row = graduated[0]
                    HatchLearningData(db).reactivate_enrollment(row, course_version=cv)
                    results.append(
                        {
                            "profile_id": str(profile.id),
                            "outcome": "reactivated",
                            "enrollment_id": str(row.id),
                            "detail": (
                                "Re-opened a previous enrollment on this course"
                                + (
                                    " (already complete — ready to graduate)"
                                    if row.status == "completed"
                                    else ""
                                )
                            ),
                        }
                    )
                    try:
                        from hatch.notifications.rep_inbox import notify_rep_course_enrolled

                        notify_rep_course_enrolled(
                            db,
                            rep_profile=profile,
                            course_id=str(course.id),
                            course_name=course.title or "Course",
                            action_url="/home/programs",
                        )
                    except Exception:
                        logger.exception(
                            "Failed course reactivation notification profile=%s course=%s",
                            profile.id,
                            course.id,
                        )
                    continue

                learning = HatchLearningData(db)
                enrollment, created = learning.try_create_enrollment(
                    user_id=profile.id,
                    organization_id=organization_id,
                    course_id=course.id,
                    course_version=cv,
                )
                if not created:
                    # Concurrent enroll won; mirror the existing-row outcomes above.
                    if enrollment.status in ("enrolled", "in_progress"):
                        results.append(
                            {
                                "profile_id": str(profile.id),
                                "outcome": "already_active",
                                "enrollment_id": str(enrollment.id),
                                "detail": "Already enrolled in this course",
                            }
                        )
                        continue
                    if enrollment.status == "completed":
                        results.append(
                            {
                                "profile_id": str(profile.id),
                                "outcome": "already_completed",
                                "enrollment_id": str(enrollment.id),
                                "detail": "Course already marked completed for this learner",
                            }
                        )
                        continue
                    learning.reactivate_enrollment(enrollment, course_version=cv)
                    results.append(
                        {
                            "profile_id": str(profile.id),
                            "outcome": "reactivated",
                            "enrollment_id": str(enrollment.id),
                            "detail": (
                                "Re-opened a previous enrollment on this course"
                                + (
                                    " (already complete — ready to graduate)"
                                    if enrollment.status == "completed"
                                    else ""
                                )
                            ),
                        }
                    )
                    try:
                        from hatch.notifications.rep_inbox import notify_rep_course_enrolled

                        notify_rep_course_enrolled(
                            db,
                            rep_profile=profile,
                            course_id=str(course.id),
                            course_name=course.title or "Course",
                            action_url="/home/programs",
                        )
                    except Exception:
                        logger.exception(
                            "Failed course reactivation notification profile=%s course=%s",
                            profile.id,
                            course.id,
                        )
                    continue

                results.append(
                    {
                        "profile_id": str(profile.id),
                        "outcome": "enrolled",
                        "enrollment_id": str(enrollment.id),
                        "detail": None,
                    }
                )
                try:
                    from hatch.notifications.rep_inbox import notify_rep_course_enrolled

                    notify_rep_course_enrolled(
                        db,
                        rep_profile=profile,
                        course_id=str(course.id),
                        course_name=course.title or "Course",
                        action_url="/home/programs",
                    )
                except Exception:
                    logger.exception(
                        "Failed course enrollment notification profile=%s course=%s",
                        profile.id,
                        course.id,
                    )

            return {
                "course_id": str(course.id),
                "course_title": course.title or "Course",
                "results": results,
            }
