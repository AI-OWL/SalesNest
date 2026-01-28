"""
Personality Profiling Engine

Business logic for automated personality profiling of CRM leads.
Performs Big Five scoring and 16 Personalities classification.
"""

import asyncio
import logging
from typing import Dict, Optional
from uuid import UUID

from app.config import settings
from app.services.personality_analysis import enrich_lead_personality

from .data import PersonalityData
from .dto import (
    BigFiveScores,
    EnrichmentStatus,
    PersonalityProfileCreate,
    PersonalityProfileUpdate,
)

logger = logging.getLogger(__name__)

# Global storage for background enrichment tasks
_background_enrichment: Dict[str, asyncio.Task] = {}


class PersonalityEngine:
    """
    Personality profiling engine.

    Handles automated personality analysis for CRM leads:
    1. Extracts behavioral signals from job_title and linkedin_url
    2. Calculates Big Five personality traits
    3. Classifies into 16 Personalities type
    """

    def __init__(self):
        """Initialize personality engine."""
        self.data = PersonalityData()

    async def enrich_lead(self, lead_id: UUID) -> bool:
        """
        Enrich a single lead with personality profiling.

        This is the main entry point for enrichment processing.
        It will:
        1. Fetch the lead data
        2. Analyze job_title and/or linkedin_url for behavioral signals
        3. Calculate Big Five scores
        4. Classify into 16 Personalities type
        5. Store results in personality_profile table

        Args:
            lead_id: Lead UUID to enrich

        Returns:
            True if enrichment succeeded, False otherwise
        """
        from app.database import get_db_session
        from app.models import Lead

        try:
            # Update status to in_progress
            await self.data.update_lead_enrichment_status(
                lead_id, EnrichmentStatus.IN_PROGRESS
            )

            # Get lead data first
            with get_db_session() as db:
                lead = db.query(Lead).filter(Lead.id == lead_id).first()
                if not lead:
                    logger.error(f"Lead {lead_id} not found")
                    await self.data.update_lead_enrichment_status(
                        lead_id, EnrichmentStatus.FAILED, error="Lead not found"
                    )
                    return False

            # Check if we have required data
            if not lead.job_title and not lead.linkedin_url:
                logger.warning(
                    f"Lead {lead_id} has no job_title or linkedin_url, skipping enrichment"
                )
                await self.data.update_lead_enrichment_status(
                    lead_id,
                    EnrichmentStatus.FAILED,
                    error="No job_title or linkedin_url available",
                )
                return False

            # Perform personality analysis using the personality_analysis service
            try:
                enrichment_result = await enrich_lead_personality(
                    job_title=lead.job_title,
                    company_name=lead.company_name,
                    linkedin_url=lead.linkedin_url,
                    api_key=settings.OPENAI_API_KEY,
                )

                ocean_scores = enrichment_result["ocean_scores"]
                classification = enrichment_result["classification"]

                # Convert OceanScores (0.0-1.0) to BigFiveScores (0-100 scale) for storage
                big_five_scores = BigFiveScores(
                    openness=ocean_scores.openness * 100,
                    conscientiousness=ocean_scores.conscientiousness * 100,
                    extraversion=ocean_scores.extraversion * 100,
                    agreeableness=ocean_scores.agreeableness * 100,
                    neuroticism=ocean_scores.neuroticism * 100,
                )

                # Get or create profile (for storing results)
                profile = await self.data.get_or_create_profile(lead_id)

                # Update profile with results
                update_data = PersonalityProfileUpdate(
                    big_five=big_five_scores,
                    personality_type=classification.mbti_code,
                    personality_type_name=classification.persona_name,
                    personality_type_description=classification.short_description,
                    big_five_confidence=classification.confidence,
                    personality_type_confidence=classification.confidence,
                    enrichment_status=EnrichmentStatus.COMPLETED,
                    raw_analysis={
                        "ocean_scores": ocean_scores.model_dump(),
                        "sales_strategy": classification.sales_strategy,
                        "category": classification.category,
                    },
                )
            except Exception as analysis_error:
                logger.error(
                    f"Error in personality analysis for lead {lead_id}: {analysis_error}",
                    exc_info=True,
                )
                raise  # Re-raise to be caught by outer exception handler

            await self.data.update_profile(lead_id, update_data)
            await self.data.update_lead_enrichment_status(
                lead_id, EnrichmentStatus.COMPLETED
            )

            logger.info(f"Successfully enriched lead {lead_id}")
            return True

        except Exception as e:
            logger.error(f"Error enriching lead {lead_id}: {e}", exc_info=True)
            await self.data.update_lead_enrichment_status(
                lead_id, EnrichmentStatus.FAILED, error=str(e)
            )
            return False


class PersonalityEnrichmentWorker:
    """
    Background worker for processing pending lead enrichments.

    Continuously checks for leads with enrichment_status='pending' and
    job_title or linkedin_url, then enriches them.
    """

    def __init__(self):
        """Initialize enrichment worker."""
        self.engine = PersonalityEngine()
        self.data = PersonalityData()
        self._running = False
        self._task: Optional[asyncio.Task] = None

    async def start(self, check_interval: int = 60):
        """
        Start the background worker.

        Args:
            check_interval: Seconds between checks for pending leads
        """
        if self._running:
            logger.warning("Enrichment worker is already running")
            return

        self._running = True
        self._task = asyncio.create_task(self._worker_loop(check_interval))
        logger.info(
            f"Personality enrichment worker started (check_interval={check_interval}s)"
        )

    async def stop(self):
        """Stop the background worker."""
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        logger.info("Personality enrichment worker stopped")

    async def _worker_loop(self, check_interval: int):
        """Main worker loop that processes pending leads."""
        while self._running:
            try:
                # Get pending leads
                pending_leads = await self.data.get_pending_leads_for_enrichment(
                    limit=10
                )

                if pending_leads:
                    logger.info(f"Found {len(pending_leads)} leads pending enrichment")

                    # Process leads (limit concurrency to avoid overwhelming the system)
                    for lead in pending_leads:
                        if not self._running:
                            break

                        # Check if enrichment is already running for this lead
                        lead_id_str = str(lead.id)
                        if lead_id_str in _background_enrichment:
                            existing_task = _background_enrichment[lead_id_str]
                            if not existing_task.done():
                                continue

                        # Start enrichment in background
                        task = asyncio.create_task(self.engine.enrich_lead(lead.id))
                        _background_enrichment[lead_id_str] = task

                        # Add done callback to clean up
                        def cleanup(task_ref, lead_id_ref):
                            _background_enrichment.pop(lead_id_ref, None)

                        task.add_done_callback(
                            lambda t, lid=lead_id_str: cleanup(t, lid)
                        )

                        # Small delay between starting tasks
                        await asyncio.sleep(1)

                else:
                    logger.debug("No pending leads found")

            except Exception as e:
                logger.error(f"Error in enrichment worker loop: {e}", exc_info=True)

            # Wait before next check
            await asyncio.sleep(check_interval)

    async def process_pending_leads(self, limit: int = 10) -> int:
        """
        Manually trigger processing of pending leads.

        Useful for immediate processing or testing.

        Args:
            limit: Maximum number of leads to process

        Returns:
            Number of leads processed
        """
        pending_leads = await self.data.get_pending_leads_for_enrichment(limit=limit)
        processed = 0

        for lead in pending_leads:
            try:
                success = await self.engine.enrich_lead(lead.id)
                if success:
                    processed += 1
            except Exception as e:
                logger.error(f"Error processing lead {lead.id}: {e}", exc_info=True)

        return processed


# Global worker instance (singleton)
_enrichment_worker: Optional[PersonalityEnrichmentWorker] = None


def get_enrichment_worker() -> PersonalityEnrichmentWorker:
    """Get the global enrichment worker instance."""
    global _enrichment_worker
    if _enrichment_worker is None:
        _enrichment_worker = PersonalityEnrichmentWorker()
    return _enrichment_worker
