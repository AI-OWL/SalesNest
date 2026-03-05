"""
PromptBuilder — renders Jinja2 templates into system prompts.

Replaces PersonaPromptGenerator with a template-driven approach.
"""

import logging
from pathlib import Path
from typing import Optional
from uuid import UUID

from jinja2 import Environment, FileSystemLoader, select_autoescape

from .context import (
    PromptContext,
    ProspectContext,
    ScoutingReportContext,
    SellerContext,
)

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).parent / "templates"


class PromptBuilder:
    """Renders system prompts from Jinja2 templates + PromptContext."""

    def __init__(self):
        self._env = Environment(
            loader=FileSystemLoader(str(TEMPLATES_DIR)),
            autoescape=select_autoescape([]),
            trim_blocks=True,
            lstrip_blocks=True,
        )

    def render(self, context: PromptContext) -> str:
        """Render the full system prompt for a call type.

        Loads ``call_types/{context.call_type}.j2`` which extends ``base.j2``.
        """
        template_path = f"call_types/{context.call_type}.j2"
        try:
            template = self._env.get_template(template_path)
        except Exception:
            logger.warning(f"Template {template_path} not found, falling back to base.j2")
            template = self._env.get_template("base.j2")

        return template.render(ctx=context).strip()

    def render_emotion_update(self, context: PromptContext, emotion: str) -> str:
        """Re-render the full prompt with an updated emotion."""
        context.current_emotion = emotion
        return self.render(context)

    @staticmethod
    def build_seller_context(organization_id: UUID) -> Optional[SellerContext]:
        """Load seller context from CompanyDna + HatchConfig + Organization."""
        from app.database import get_db_session
        from app.models.company_dna import CompanyDna
        from app.models.hatch_config import HatchConfig
        from app.models.organizations import Organization

        with get_db_session() as db:
            org = db.query(Organization).filter(Organization.id == organization_id).first()
            if not org:
                return None

            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == organization_id)
                .first()
            )
            hatch = (
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == organization_id)
                .first()
            )

            seller = SellerContext(
                company_name=dna.company_name if dna else org.name,
                industry=dna.industry if dna else org.industry,
                what_selling=org.what_selling,
            )

            if dna:
                seller.icp_description = dna.icp_description
                seller.prospect_roles = dna.prospect_roles or []
                seller.sales_methodology = dna.sales_methodology
                seller.common_objections = dna.ai_generated_objections or []

            if hatch:
                seller.product_description = hatch.product_description
                seller.value_proposition = hatch.core_value_proposition
                seller.common_buying_scenarios = hatch.common_buying_scenarios or []
                if hatch.common_objections:
                    seller.common_objections = list(
                        set(seller.common_objections + (hatch.common_objections or []))
                    )

            return seller

    @staticmethod
    def build_prospect_from_persona(persona) -> ProspectContext:
        """Convert a Persona model / PersonaResponse into ProspectContext."""
        name = getattr(persona, "name", "Prospect")
        return ProspectContext(
            name=name,
            job_title=getattr(persona, "role", None) or getattr(persona, "job_title", None),
            company_name=getattr(persona, "company", None)
            or getattr(persona, "company_name", None),
            industry=getattr(persona, "industry", None),
            background=getattr(persona, "background", None),
            objections=getattr(persona, "objection_patterns", None)
            or getattr(persona, "objections", []),
            system_prompt=getattr(persona, "system_prompt", None),
        )

    @staticmethod
    def build_scouting_context(scouting_report) -> Optional[ScoutingReportContext]:
        """Convert a ScoutingReport model into ScoutingReportContext."""
        if not scouting_report:
            return None
        return ScoutingReportContext(
            professional_background=getattr(scouting_report, "professional_background", None),
            personality_profile=getattr(scouting_report, "personality_profile", None),
            conversation_starters=getattr(scouting_report, "conversation_starters", None),
            executive_summary=getattr(scouting_report, "executive_summary", None),
            recommended_approach=getattr(scouting_report, "recommended_approach", None),
        )
