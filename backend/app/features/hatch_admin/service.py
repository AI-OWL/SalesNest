"""
Hatch Admin Service - Business logic for Hatch configuration
"""

import logging
from typing import Optional
from uuid import UUID

from app.database import get_db_session
from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig
from app.models.organizations import Organization
from app.models.profiles import Profile

from .schemas import (
    ChecklistResponse,
    CompanyDnaResponse,
    DashboardResponse,
    HatchConfigResponse,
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
        "label": "Generate Training Curriculum",
        "order": 4,
        "route": "/hatch/admin/curriculum",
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
    def require_owner_or_admin(self, user_id: str) -> Profile:
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")
            if profile.role not in ("owner", "admin"):
                raise PermissionError("Only owners and admins can configure Hatch")
            if not profile.organization_id:
                raise ValueError("User has no organization")
            return profile

    def get_org_id(self, user_id: str) -> UUID:
        profile = self.require_owner_or_admin(user_id)
        return profile.organization_id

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

    def upsert_company_dna(self, organization_id: UUID, data: dict) -> CompanyDnaResponse:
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

            progress = {
                "company_dna": self._is_dna_complete(dna),
                "sales_outcomes": self._is_sales_outcomes_complete(config),
                "product_context": self._is_product_context_complete(config),
                "generate_curriculum": config.curriculum_generated,
                "completion_rules": self._is_completion_rules_complete(config),
                "training_structure": self._is_training_structure_complete(config),
                "invite_new_hires": False,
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
            org = db.query(Organization).filter(Organization.id == organization_id).first()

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
