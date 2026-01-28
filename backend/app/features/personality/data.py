"""
Personality Profiling Data Layer

Database operations for personality profiles using SQLAlchemy.
"""

import logging
from typing import List, Optional
from uuid import UUID

from sqlalchemy import and_, or_

from app.database import get_db_session
from app.models import Lead, PersonalityProfile

from .dto import (
    EnrichmentStatus,
    PersonalityProfileCreate,
    PersonalityProfileResponse,
    PersonalityProfileUpdate,
)

logger = logging.getLogger(__name__)


class PersonalityData:
    """Data access layer for personality profiles."""

    def profile_to_response(
        self, profile: PersonalityProfile
    ) -> PersonalityProfileResponse:
        """Convert PersonalityProfile model to response DTO."""
        from .dto import BigFiveScores

        big_five = None
        if any(
            [
                profile.openness is not None,
                profile.conscientiousness is not None,
                profile.extraversion is not None,
                profile.agreeableness is not None,
                profile.neuroticism is not None,
            ]
        ):
            big_five = BigFiveScores(
                openness=profile.openness,
                conscientiousness=profile.conscientiousness,
                extraversion=profile.extraversion,
                agreeableness=profile.agreeableness,
                neuroticism=profile.neuroticism,
            )

        return PersonalityProfileResponse(
            id=profile.id,
            lead_id=profile.lead_id,
            big_five=big_five,
            personality_type=profile.personality_type,
            personality_type_name=profile.personality_type_name,
            personality_type_description=profile.personality_type_description,
            big_five_confidence=profile.big_five_confidence,
            personality_type_confidence=profile.personality_type_confidence,
            enrichment_status=EnrichmentStatus(profile.enrichment_status),
            enrichment_error=profile.enrichment_error,
            raw_analysis=profile.raw_analysis or {},
            evidence=profile.evidence or {},
            created_at=profile.created_at,
            updated_at=profile.updated_at,
        )

    async def get_profile_by_lead_id(
        self, lead_id: UUID
    ) -> Optional[PersonalityProfileResponse]:
        """Get personality profile by lead ID."""
        with get_db_session() as db:
            profile = (
                db.query(PersonalityProfile)
                .filter(PersonalityProfile.lead_id == lead_id)
                .first()
            )
            if profile:
                return self.profile_to_response(profile)
            return None

    async def get_pending_leads_for_enrichment(self, limit: int = 100) -> List[Lead]:
        """
        Get leads that are pending enrichment and have job_title or linkedin_url.

        This is the entry point for the enrichment worker.

        Only processes leads with job_title or linkedin_url (non-null, non-empty).

        Args:
            limit: Maximum number of leads to return

        Returns:
            List of Lead models ready for enrichment
        """
        with get_db_session() as db:
            leads = (
                db.query(Lead)
                .filter(
                    and_(
                        Lead.enrichment_status == "pending",
                        or_(
                            and_(Lead.job_title.isnot(None), Lead.job_title != ""),
                            and_(
                                Lead.linkedin_url.isnot(None), Lead.linkedin_url != ""
                            ),
                        ),
                    )
                )
                .limit(limit)
                .all()
            )
            return leads

    async def create_profile(
        self, data: PersonalityProfileCreate
    ) -> PersonalityProfileResponse:
        """Create a new personality profile."""
        with get_db_session() as db:
            profile = PersonalityProfile(
                lead_id=data.lead_id,
                openness=data.big_five.openness if data.big_five else None,
                conscientiousness=(
                    data.big_five.conscientiousness if data.big_five else None
                ),
                extraversion=data.big_five.extraversion if data.big_five else None,
                agreeableness=data.big_five.agreeableness if data.big_five else None,
                neuroticism=data.big_five.neuroticism if data.big_five else None,
                personality_type=data.personality_type,
                personality_type_name=data.personality_type_name,
                personality_type_description=data.personality_type_description,
                big_five_confidence=data.big_five_confidence,
                personality_type_confidence=data.personality_type_confidence,
                raw_analysis=data.raw_analysis or {},
                evidence=data.evidence or {},
            )
            db.add(profile)
            db.flush()
            db.refresh(profile)
            return self.profile_to_response(profile)

    async def update_profile(
        self, lead_id: UUID, data: PersonalityProfileUpdate
    ) -> Optional[PersonalityProfileResponse]:
        """Update an existing personality profile."""
        with get_db_session() as db:
            profile = (
                db.query(PersonalityProfile)
                .filter(PersonalityProfile.lead_id == lead_id)
                .first()
            )
            if not profile:
                return None

            # Update Big Five scores
            if data.big_five:
                profile.openness = data.big_five.openness
                profile.conscientiousness = data.big_five.conscientiousness
                profile.extraversion = data.big_five.extraversion
                profile.agreeableness = data.big_five.agreeableness
                profile.neuroticism = data.big_five.neuroticism

            # Update other fields
            if data.personality_type is not None:
                profile.personality_type = data.personality_type
            if data.personality_type_name is not None:
                profile.personality_type_name = data.personality_type_name
            if data.personality_type_description is not None:
                profile.personality_type_description = data.personality_type_description
            if data.big_five_confidence is not None:
                profile.big_five_confidence = data.big_five_confidence
            if data.personality_type_confidence is not None:
                profile.personality_type_confidence = data.personality_type_confidence
            if data.enrichment_status is not None:
                profile.enrichment_status = data.enrichment_status.value
            if data.enrichment_error is not None:
                profile.enrichment_error = data.enrichment_error
            if data.raw_analysis is not None:
                profile.raw_analysis = data.raw_analysis
            if data.evidence is not None:
                profile.evidence = data.evidence

            db.flush()
            db.refresh(profile)
            return self.profile_to_response(profile)

    async def update_lead_enrichment_status(
        self, lead_id: UUID, status: EnrichmentStatus, error: Optional[str] = None
    ) -> bool:
        """Update the enrichment status of a lead."""
        with get_db_session() as db:
            lead = db.query(Lead).filter(Lead.id == lead_id).first()
            if not lead:
                return False
            lead.enrichment_status = status.value
            if error:
                # Store error in personality profile if it exists
                profile = (
                    db.query(PersonalityProfile)
                    .filter(PersonalityProfile.lead_id == lead_id)
                    .first()
                )
                if profile:
                    profile.enrichment_error = error
            db.flush()
            return True

    async def get_or_create_profile(self, lead_id: UUID) -> PersonalityProfile:
        """
        Get existing profile or create a new one.

        Returns the profile ID - the profile should be fetched when needed.
        """
        with get_db_session() as db:
            profile = (
                db.query(PersonalityProfile)
                .filter(PersonalityProfile.lead_id == lead_id)
                .first()
            )
            if not profile:
                profile = PersonalityProfile(
                    lead_id=lead_id,
                    enrichment_status="pending",
                )
                db.add(profile)
                db.flush()
                db.refresh(profile)
            # Return the profile ID - caller should fetch when needed
            return profile
