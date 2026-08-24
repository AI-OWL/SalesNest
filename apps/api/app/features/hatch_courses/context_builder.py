"""
Shared Company Context Builder - Builds a comprehensive context string
from CompanyDna + HatchConfig for use by all AI course generation modules.
"""

from uuid import UUID

from app.database import get_db_session
from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.features.hatch_courses.generation_prompts import build_senior_rep_persona
from app.models.hatch_config import HatchConfig
from app.prompts.coach.coach_voice import COACH_FULL_CONTRACT


def build_company_context(organization_id: UUID) -> str:
    """Build a comprehensive context string from DNA, web sources, and Hatch config."""
    base = build_full_generation_context(organization_id)
    persona = build_senior_rep_persona(organization_id)
    coach = COACH_FULL_CONTRACT.strip()
    extras: list[str] = []

    with get_db_session() as db:
        config = (
            db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        )
        if config:
            if config.core_value_proposition and config.core_value_proposition not in base:
                extras.append(f"CORE VALUE PROP: {config.core_value_proposition}")
            if config.common_objections:
                extras.append(f"COMMON OBJECTIONS: {', '.join(config.common_objections)}")
            if config.common_buying_scenarios:
                extras.append(f"BUYING SCENARIOS: {', '.join(config.common_buying_scenarios)}")
            if config.training_duration:
                extras.append(f"TRAINING DURATION: {config.training_duration}")
            if config.must_complete_all_modules is not None:
                extras.append(f"MUST COMPLETE ALL MODULES: {config.must_complete_all_modules}")
            if config.can_skip_optional is not None:
                extras.append(f"CAN SKIP OPTIONAL: {config.can_skip_optional}")
            if config.can_retry_failed is not None:
                extras.append(f"CAN RETRY FAILED: {config.can_retry_failed}")

    parts = [base, coach, persona]
    if extras:
        parts.append("HATCH TRAINING CONFIG:\n" + "\n".join(extras))
    return "\n\n".join(parts)
