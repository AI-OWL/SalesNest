"""
Intelligence Data Layer - Database operations using SQLAlchemy

Handles CRUD for leads, scouting reports, and research cache.
"""

import logging
from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.database import get_db_session
from app.models import Lead, ScoutingReport

from .dto import (
    BatchLeadResponse,
    ConversationStarters,
    EnrichmentStatus,
    LeadCreate,
    LeadResponse,
    LeadUpdate,
    PersonalityProfile,
    ProfessionalBackground,
    ScoutingReportResponse,
)

logger = logging.getLogger(__name__)


class IntelligenceData:
    """Data access layer for intelligence feature"""

    def __init__(self, token: Optional[str] = None):
        """
        Initialize data layer.

        Args:
            token: JWT token (for future RLS support)
        """
        self.token = token

    # =========================================================================
    # LEAD OPERATIONS
    # =========================================================================

    def _lead_to_response(self, lead: Lead) -> LeadResponse:
        """Convert Lead model to response DTO"""
        return LeadResponse(
            id=lead.id,
            user_id=lead.user_id,
            organization_id=lead.organization_id,
            first_name=lead.first_name,
            last_name=lead.last_name,
            full_name=lead.full_name,
            email=lead.email,
            phone=lead.phone,
            company_name=lead.company_name,
            job_title=lead.job_title,
            linkedin_url=lead.linkedin_url,
            source=lead.source,
            source_id=lead.source_id,
            enrichment_status=lead.enrichment_status,
            has_scouting_report=lead.scouting_report is not None,
            created_at=lead.created_at,
            updated_at=lead.updated_at,
        )

    async def create_lead(self, user_id: UUID, lead: LeadCreate) -> LeadResponse:
        """Create a new lead"""
        try:
            with get_db_session() as db:
                new_lead = Lead(
                    user_id=user_id,
                    first_name=lead.first_name,
                    last_name=lead.last_name,
                    email=lead.email,
                    phone=lead.phone,
                    company_name=lead.company_name,
                    job_title=lead.job_title,
                    linkedin_url=lead.linkedin_url,
                    source=(lead.source.value if hasattr(lead.source, "value") else lead.source),
                    source_id=lead.source_id,
                    enrichment_status="pending",
                )
                db.add(new_lead)
                db.flush()
                return self._lead_to_response(new_lead)
        except Exception as e:
            logger.error(f"Error creating lead: {e}")
            raise

    async def get_lead(self, lead_id: UUID) -> Optional[LeadResponse]:
        """Get lead by ID"""
        try:
            print(f"🔍 [DATA] Getting lead: {lead_id}")
            print(f"🔍 [DATA] Lead ID type: {type(lead_id)}")

            with get_db_session() as db:
                print(f"🔍 [DATA] DB session created")
                lead = db.query(Lead).filter(Lead.id == lead_id).first()
                print(f"🔍 [DATA] Query result: {lead}")

                if lead:
                    print(f"🔍 [DATA] Lead found: {lead.first_name} {lead.last_name}")
                    return self._lead_to_response(lead)
                else:
                    print(f"❌ [DATA] Lead NOT found in database")
                    return None
        except Exception as e:
            logger.error(f"Error getting lead {lead_id}: {e}")
            print(f"❌ [DATA] Exception: {e}")
            import traceback

            traceback.print_exc()
            return None

    async def list_leads(
        self,
        user_id: UUID,
        page: int = 1,
        per_page: int = 20,
        status: Optional[str] = None,
    ) -> Dict[str, Any]:
        """List leads for a user with pagination"""
        try:
            with get_db_session() as db:
                query = db.query(Lead).filter(Lead.user_id == user_id)

                if status:
                    query = query.filter(Lead.enrichment_status == status)

                # Get total count
                total = query.count()

                # Paginate
                offset = (page - 1) * per_page
                leads = query.order_by(Lead.created_at.desc()).offset(offset).limit(per_page).all()

                return {
                    "leads": [self._lead_to_response(l) for l in leads],
                    "total": total,
                    "page": page,
                    "per_page": per_page,
                }
        except Exception as e:
            logger.error(f"Error listing leads: {e}")
            return {"leads": [], "total": 0, "page": page, "per_page": per_page}

    async def update_lead(self, lead_id: UUID, updates: LeadUpdate) -> Optional[LeadResponse]:
        """Update lead fields"""
        try:
            with get_db_session() as db:
                lead = db.query(Lead).filter(Lead.id == lead_id).first()
                if not lead:
                    return None

                update_dict = updates.model_dump(exclude_unset=True)
                for key, value in update_dict.items():
                    setattr(lead, key, value)

                lead.updated_at = datetime.utcnow()
                db.flush()
                return self._lead_to_response(lead)
        except Exception as e:
            logger.error(f"Error updating lead {lead_id}: {e}")
            return None

    async def update_lead_status(self, lead_id: UUID, status: EnrichmentStatus) -> bool:
        """Update lead enrichment status"""
        try:
            with get_db_session() as db:
                lead = db.query(Lead).filter(Lead.id == lead_id).first()
                if lead:
                    lead.enrichment_status = status.value if hasattr(status, "value") else status
                    lead.updated_at = datetime.utcnow()
                    return True
                return False
        except Exception as e:
            logger.error(f"Error updating lead status: {e}")
            return False

    async def delete_lead(self, lead_id: UUID) -> bool:
        """Delete a lead"""
        try:
            with get_db_session() as db:
                lead = db.query(Lead).filter(Lead.id == lead_id).first()
                if lead:
                    db.delete(lead)
                    return True
                return False
        except Exception as e:
            logger.error(f"Error deleting lead {lead_id}: {e}")
            return False

    async def get_leads_batch(
        self, lead_ids: List[UUID], user_id: UUID
    ) -> BatchLeadResponse:
        """Get multiple leads by ID in a single query, filtered by ownership."""
        try:
            with get_db_session() as db:
                leads = (
                    db.query(Lead)
                    .filter(Lead.id.in_(lead_ids), Lead.user_id == user_id)
                    .all()
                )
                leads_dict = {str(lead.id): self._lead_to_response(lead) for lead in leads}
                found_ids = set(leads_dict.keys())
                not_found = [str(lid) for lid in lead_ids if str(lid) not in found_ids]
                return BatchLeadResponse(leads=leads_dict, not_found=not_found)
        except Exception as e:
            logger.error(f"Error getting leads batch: {e}")
            return BatchLeadResponse(
                leads={}, not_found=[str(lid) for lid in lead_ids]
            )

    # =========================================================================
    # SCOUTING REPORT OPERATIONS
    # =========================================================================

    def _report_to_response(self, report: ScoutingReport) -> ScoutingReportResponse:
        """Convert ScoutingReport model to response DTO"""
        # Parse JSONB fields into typed models
        prof = report.professional_background or {}
        pers = report.personality_profile or {}
        conv = report.conversation_starters or {}

        return ScoutingReportResponse(
            id=report.id,
            lead_id=report.lead_id,
            professional=ProfessionalBackground(
                current_role=prof.get("current_role"),
                current_company=prof.get("current_company"),
                years_experience=prof.get("years_experience"),
                career_history=prof.get("career_history", []),
                education=prof.get("education", []),
                skills=prof.get("skills", []),
                confidence=prof.get("confidence", 0.0),
            ),
            personality=PersonalityProfile(
                predicted_disc_type=pers.get("predicted_disc_type"),
                disc_confidence=pers.get("disc_confidence", 0.0),
                communication_style=pers.get("communication_style"),
                decision_making_style=pers.get("decision_making_style"),
                values=pers.get("values", []),
                interests=pers.get("interests", []),
                evidence=pers.get("evidence", []),
            ),
            conversation=ConversationStarters(
                recent_news=conv.get("recent_news", []),
                shared_interests=conv.get("shared_interests", []),
                pain_points=conv.get("pain_points", []),
                topics_to_avoid=conv.get("topics_to_avoid", []),
                ice_breakers=conv.get("ice_breakers", []),
            ),
            social_profiles=report.social_profiles or {},
            executive_summary=report.executive_summary,
            recommended_approach=report.recommended_approach,
            communication_tips=report.communication_tips or [],
            confidence_score=float(report.confidence_score or 0),
            data_sources=report.data_sources or [],
            researched_at=report.created_at,
            cost_cents=report.total_cost_cents or 0,
            research_duration_ms=report.research_duration_ms,
        )

    async def get_scouting_report(self, lead_id: UUID) -> Optional[ScoutingReportResponse]:
        """Get scouting report for a lead"""
        try:
            with get_db_session() as db:
                report = db.query(ScoutingReport).filter(ScoutingReport.lead_id == lead_id).first()
                return self._report_to_response(report) if report else None
        except Exception as e:
            logger.error(f"Error getting report for lead {lead_id}: {e}")
            return None

    async def save_scouting_report(
        self,
        lead_id: UUID,
        report_data: Dict[str, Any],
        duration_ms: int = 0,
        cost_cents: int = 0,
    ) -> Optional[ScoutingReportResponse]:
        """Save or update scouting report"""
        try:
            # Log what we're saving
            logger.info(f"Saving scouting report for lead {lead_id}")
            logger.info(f"Report data keys: {report_data.keys()}")

            with get_db_session() as db:
                # Check if report exists
                existing = (
                    db.query(ScoutingReport).filter(ScoutingReport.lead_id == lead_id).first()
                )

                if existing:
                    # Update existing
                    existing.professional_background = report_data.get(
                        "professional_background", {}
                    )
                    existing.personality_profile = report_data.get("personality_profile", {})
                    existing.conversation_starters = report_data.get("conversation_starters", {})
                    existing.social_profiles = report_data.get("social_profiles", {})
                    existing.executive_summary = report_data.get("executive_summary")
                    existing.recommended_approach = report_data.get("recommended_approach")
                    existing.communication_tips = report_data.get("communication_tips", [])
                    existing.confidence_score = report_data.get("confidence_score", 0)
                    existing.data_sources = report_data.get("data_sources", [])
                    existing.research_duration_ms = duration_ms
                    existing.total_cost_cents = cost_cents
                    existing.updated_at = datetime.utcnow()
                    db.flush()
                    logger.info(f"Updated existing report for lead {lead_id}")
                    return self._report_to_response(existing)
                else:
                    # Create new
                    new_report = ScoutingReport(
                        lead_id=lead_id,
                        professional_background=report_data.get("professional_background", {}),
                        personality_profile=report_data.get("personality_profile", {}),
                        conversation_starters=report_data.get("conversation_starters", {}),
                        social_profiles=report_data.get("social_profiles", {}),
                        executive_summary=report_data.get("executive_summary"),
                        recommended_approach=report_data.get("recommended_approach"),
                        communication_tips=report_data.get("communication_tips", []),
                        confidence_score=report_data.get("confidence_score", 0),
                        data_sources=report_data.get("data_sources", []),
                        research_duration_ms=duration_ms,
                        total_cost_cents=cost_cents,
                    )
                    db.add(new_report)
                    db.flush()
                    logger.info(f"Created new report for lead {lead_id}")
                    return self._report_to_response(new_report)
        except Exception as e:
            logger.error(f"Error saving report for lead {lead_id}: {e}", exc_info=True)
            return None

    async def delete_scouting_report(self, lead_id: UUID) -> bool:
        """Delete scouting report for a lead"""
        try:
            with get_db_session() as db:
                report = db.query(ScoutingReport).filter(ScoutingReport.lead_id == lead_id).first()
                if report:
                    db.delete(report)
                    return True
                return False
        except Exception as e:
            logger.error(f"Error deleting report for lead {lead_id}: {e}")
            return False
