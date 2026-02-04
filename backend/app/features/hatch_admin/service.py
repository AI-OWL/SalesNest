"""
Hatch Admin Service - Business logic for Hatch configuration
"""

import logging
from typing import Optional
from uuid import UUID

from sqlalchemy import func

from app.database import get_db_session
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

CHECKLIST_ITEMS = [
    {
        "key": "company_dna",
        "label": "Define Company DNA",
        "order": 1,
        "route": "/hatch/admin/company-dna",
    },
    {
        "key": "sales_outcomes",
        "label": "Define Sales Outcomes",
        "order": 2,
        "route": "/hatch/admin/sales-outcomes",
    },
    {
        "key": "product_context",
        "label": "Product & Messaging Context",
        "order": 3,
        "route": "/hatch/admin/product-context",
    },
    {
        "key": "generate_curriculum",
        "label": "Create Training Course",
        "order": 4,
        "route": "/hatch/admin/course",
    },
    {
        "key": "completion_rules",
        "label": "Set Completion Rules",
        "order": 5,
        "route": "/hatch/admin/completion-rules",
    },
    {
        "key": "training_structure",
        "label": "Configure Training Structure",
        "order": 6,
        "route": "/hatch/admin/training-structure",
    },
    {
        "key": "invite_new_hires",
        "label": "Invite New Hires",
        "order": 7,
        "route": "/hatch/admin/invite",
    },
]


class HatchAdminService:
    # --- Company DNA ---

    def get_company_dna(self, organization_id: UUID) -> Optional[CompanyDnaResponse]:
        with get_db_session() as db:
            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == organization_id)
                .first()
            )
            if not dna:
                return None
            return CompanyDnaResponse.model_validate(dna)

    def upsert_company_dna(
        self, organization_id: UUID, data: dict
    ) -> CompanyDnaResponse:
        with get_db_session() as db:
            existing = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == organization_id)
                .first()
            )

            if existing:
                for key, value in data.items():
                    if value is not None:
                        setattr(existing, key, value)
                db.flush()
                return CompanyDnaResponse.model_validate(existing)
            else:
                org = (
                    db.query(Organization)
                    .filter(Organization.id == organization_id)
                    .first()
                )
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
            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == organization_id)
                .first()
            )
            if not dna:
                raise ValueError("Company DNA not found. Create it first.")
            dna.ai_generated_objections = objections
            dna.ai_insights = insights
            db.flush()
            return CompanyDnaResponse.model_validate(dna)

    def get_dna_data_for_ai(self, organization_id: UUID) -> Optional[dict]:
        """Return raw DNA fields as dict for the AI generator."""
        with get_db_session() as db:
            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == organization_id)
                .first()
            )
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
            config = (
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == organization_id)
                .first()
            )
            if not config:
                config = HatchConfig(organization_id=organization_id)
                db.add(config)
                db.flush()
            return HatchConfigResponse.model_validate(config)

    def update_config(self, organization_id: UUID, data: dict) -> HatchConfigResponse:
        with get_db_session() as db:
            config = (
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == organization_id)
                .first()
            )
            if not config:
                config = HatchConfig(organization_id=organization_id)
                db.add(config)
                db.flush()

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
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == organization_id)
                .first()
            )
            if not config:
                raise ValueError("Hatch config not found")
            config.curriculum_generated = True
            db.flush()

    def check_curriculum_prerequisites(self, organization_id: UUID) -> Optional[str]:
        """Return error message if prerequisites not met, None if OK."""
        with get_db_session() as db:
            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == organization_id)
                .first()
            )
            if not dna:
                return "Complete Company DNA first"

            config = (
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == organization_id)
                .first()
            )
            if not config:
                return "Define sales outcomes first"
            if not self._is_sales_outcomes_complete(config):
                return "Define sales outcomes first"
            if not self._is_product_context_complete(config):
                return "Complete product context first"
            return None

    # --- Checklist Progress ---

    def compute_checklist_progress(self, organization_id: UUID) -> dict:
        """Recompute checklist progress from actual data."""
        with get_db_session() as db:
            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == organization_id)
                .first()
            )
            config = (
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == organization_id)
                .first()
            )
            if not config:
                config = HatchConfig(organization_id=organization_id)
                db.add(config)
                db.flush()

            # Check if a course exists (with at least one module = scaffolding approved)
            course = (
                db.query(HatchCourse)
                .filter(HatchCourse.organization_id == organization_id)
                .filter(HatchCourse.is_active == True)
                .first()
            )
            has_course = course is not None and len(course.modules) > 0

            # Check if any team invitations have been sent (pending or accepted)
            invitation_count = (
                db.query(func.count(TeamInvitation.id))
                .filter(TeamInvitation.organization_id == organization_id)
                .filter(TeamInvitation.status.in_(["pending", "accepted"]))
                .scalar()
            )
            has_invites = invitation_count > 0

            progress = {
                "company_dna": self._is_dna_complete(dna),
                "sales_outcomes": self._is_sales_outcomes_complete(config),
                "product_context": self._is_product_context_complete(config),
                "generate_curriculum": has_course or config.curriculum_generated,
                "completion_rules": self._is_completion_rules_complete(config),
                "training_structure": self._is_training_structure_complete(config),
                "invite_new_hires": has_invites,
            }

            config.setup_checklist_progress = progress
            config.setup_completed = all(progress.values())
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
            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == organization_id)
                .first()
            )
            config = (
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == organization_id)
                .first()
            )
            org = (
                db.query(Organization)
                .filter(Organization.id == organization_id)
                .first()
            )

            # Invited count placeholder until Plan 2 integration
            invited_count = 0

            return DashboardResponse(
                checklist=checklist,
                organization_name=org.name if org else "",
                has_company_dna=dna is not None,
                has_hatch_config=config is not None,
                invited_count=invited_count,
                setup_completed=config.setup_completed if config else False,
            )

    def get_enhanced_dashboard(
        self, organization_id: UUID
    ) -> EnhancedDashboardResponse:
        """Get dashboard data with team stats and course summary."""
        checklist = self.get_checklist(organization_id)

        with get_db_session() as db:
            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == organization_id)
                .first()
            )
            config = (
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == organization_id)
                .first()
            )
            org = (
                db.query(Organization)
                .filter(Organization.id == organization_id)
                .first()
            )

            # Get active course summary
            course = (
                db.query(HatchCourse)
                .filter(HatchCourse.organization_id == organization_id)
                .filter(HatchCourse.is_active == True)
                .first()
            )

            course_summary = CourseSummary()
            if course:
                module_count = len(course.modules)
                has_content = any(len(m.content_blocks) > 0 for m in course.modules)
                course_summary = CourseSummary(
                    id=course.id,
                    title=course.title,
                    status=course.status,
                    module_count=module_count,
                    has_content=has_content,
                )

            # Get team stats from enrollments
            team_stats = TeamStats()
            if course:
                enrollments = (
                    db.query(HatchEnrollment)
                    .filter(HatchEnrollment.course_id == course.id)
                    .all()
                )

                total_enrolled = len(enrollments)
                in_progress = sum(1 for e in enrollments if e.status == "in_progress")
                completed = sum(1 for e in enrollments if e.status == "completed")
                graduated = sum(1 for e in enrollments if e.status == "graduated")

                # Calculate average progress from module_progress table
                avg_progress = 0.0
                if total_enrolled > 0:
                    total_modules = len(course.modules)
                    if total_modules > 0:
                        progress_sum = 0.0
                        for enrollment in enrollments:
                            # Count completed modules for this enrollment
                            completed_modules = (
                                db.query(func.count(HatchModuleProgress.id))
                                .filter(
                                    HatchModuleProgress.enrollment_id == enrollment.id,
                                    HatchModuleProgress.status == "completed",
                                )
                                .scalar()
                            )
                            user_progress = (completed_modules / total_modules) * 100
                            progress_sum += user_progress
                        avg_progress = progress_sum / total_enrolled

                team_stats = TeamStats(
                    total_enrolled=total_enrolled,
                    in_progress=in_progress,
                    completed=completed,
                    graduated=graduated,
                    avg_progress_percent=round(avg_progress, 1),
                )

            invited_count = 0

            return EnhancedDashboardResponse(
                checklist=checklist,
                organization_name=org.name if org else "",
                has_company_dna=dna is not None,
                has_hatch_config=config is not None,
                invited_count=invited_count,
                setup_completed=config.setup_completed if config else False,
                team_stats=team_stats,
                course_summary=course_summary,
            )

    # --- Course Preview ---

    def get_course_preview(
        self, organization_id: UUID
    ) -> Optional[CoursePreviewResponse]:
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
                    for block in sorted(
                        module.content_blocks, key=lambda b: b.order_index
                    )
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
    def _is_sales_outcomes_complete(config: HatchConfig) -> bool:
        return bool(
            config.sales_outcomes
            and isinstance(config.sales_outcomes, list)
            and 2 <= len(config.sales_outcomes) <= 3
        )

    @staticmethod
    def _is_product_context_complete(config: HatchConfig) -> bool:
        return bool(config.product_description and config.core_value_proposition)

    @staticmethod
    def _is_completion_rules_complete(config: HatchConfig) -> bool:
        return config.must_complete_all_modules is not None

    @staticmethod
    def _is_training_structure_complete(config: HatchConfig) -> bool:
        return bool(
            config.training_duration
            and config.training_mix
            and config.min_ai_calls is not None
            and config.min_passing_score is not None
        )

    # --- Dev Tools ---

    def dev_reset_full(
        self, organization_id: UUID, include_company_dna: bool = False
    ) -> dict:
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
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == organization_id)
                .first()
            )
            if config:
                config.sales_outcomes = None
                config.product_description = None
                config.core_value_proposition = None
                config.common_objections = None
                config.common_buying_scenarios = None
                config.training_duration = None
                config.training_mix = None
                config.min_ai_calls = None
                config.min_passing_score = None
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
            "message": f"Full reset complete{' (including Company DNA)' if include_company_dna else ''}",
        }

    def dev_reset_curriculum(self, organization_id: UUID) -> dict:
        """
        DEV ONLY: Archive existing course and reset curriculum step.
        Allows creating a new course without losing Company DNA and sales outcomes.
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
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == organization_id)
                .first()
            )
            if config:
                config.curriculum_generated = False
                # Update checklist progress to mark step 4 incomplete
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
                    .filter(
                        (HatchCourse.is_active == True)
                        | (HatchCourse.status == "published")
                    )
                    .order_by(HatchCourse.created_at.desc())
                    .first()
                )
            if not course:
                return None

            # Check if already enrolled in this course
            existing = (
                db.query(HatchEnrollment)
                .filter(
                    HatchEnrollment.user_id == user_id,
                    HatchEnrollment.course_id == course.id,
                )
                .first()
            )
            if existing:
                # Deactivate any other enrollments so this one becomes active
                db.query(HatchEnrollment).filter(
                    HatchEnrollment.user_id == user_id,
                    HatchEnrollment.course_id != course.id,
                    HatchEnrollment.status.in_(["enrolled", "in_progress"]),
                ).update({"status": "graduated"}, synchronize_session=False)
                db.flush()
                return {
                    "success": True,
                    "message": "Already enrolled in this course",
                    "enrollment_id": str(existing.id),
                    "course_id": str(course.id),
                    "course_title": course.title,
                }

            # Deactivate existing enrollments in other courses
            db.query(HatchEnrollment).filter(
                HatchEnrollment.user_id == user_id,
                HatchEnrollment.status.in_(["enrolled", "in_progress"]),
            ).update({"status": "graduated"}, synchronize_session=False)

            # Create enrollment
            enrollment = HatchEnrollment(
                user_id=user_id,
                organization_id=organization_id,
                course_id=course.id,
                course_version=str(course.version),
                status="enrolled",
            )
            db.add(enrollment)
            db.flush()

            return {
                "success": True,
                "message": f"Enrolled in '{course.title}'",
                "enrollment_id": str(enrollment.id),
                "course_id": str(course.id),
                "course_title": course.title,
            }
