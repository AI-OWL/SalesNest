"""
Intelligence Engine - Business logic coordinator for lead research

Orchestrates:
- Lead CRUD operations
- Research workflow execution
- Scouting report generation
- Progress streaming
"""

import asyncio
import logging
from datetime import datetime
from typing import Any, AsyncGenerator, Dict, List, Optional
from uuid import UUID

from .cache import get_cache
from .data import IntelligenceData
from .dto import (
    EnrichmentStatus,
    LeadCreate,
    LeadResponse,
    LeadUpdate,
    ResearchProgressEvent,
    ResearchRequest,
    ResearchStatusResponse,
    ScoutingReportResponse,
    SocialResearchRequest,
)
from .research import KnowledgeBase, ResearchOrchestrator

logger = logging.getLogger(__name__)

# Global storage for background research tasks and their event queues
_background_research: Dict[str, asyncio.Task] = {}
_research_queues: Dict[str, asyncio.Queue] = {}


class IntelligenceEngine:
    """
    Main engine for the intelligence feature.

    Handles business logic for:
    - Lead management
    - Research execution
    - Report generation
    """

    def __init__(self, token: Optional[str] = None):
        """
        Initialize engine.

        Args:
            token: JWT token for authenticated database operations
        """
        self.data = IntelligenceData(token)
        self._active_research: Dict[str, ResearchOrchestrator] = {}

    # =========================================================================
    # LEAD OPERATIONS
    # =========================================================================

    async def create_lead(self, user_id: UUID, lead: LeadCreate) -> LeadResponse:
        """Create a new lead"""
        return await self.data.create_lead(user_id, lead)

    async def get_lead(self, lead_id: UUID) -> Optional[LeadResponse]:
        """Get a lead by ID"""
        return await self.data.get_lead(lead_id)

    async def list_leads(
        self,
        user_id: UUID,
        page: int = 1,
        per_page: int = 20,
        status: Optional[str] = None,
    ) -> Dict[str, Any]:
        """List leads for a user with pagination"""
        return await self.data.list_leads(user_id, page, per_page, status)

    async def update_lead(self, lead_id: UUID, updates: LeadUpdate) -> Optional[LeadResponse]:
        """Update a lead"""
        return await self.data.update_lead(lead_id, updates)

    async def delete_lead(self, lead_id: UUID) -> bool:
        """Delete a lead"""
        return await self.data.delete_lead(lead_id)

    # =========================================================================
    # RESEARCH OPERATIONS
    # =========================================================================

    async def start_research(
        self, lead_id: UUID, request: ResearchRequest
    ) -> AsyncGenerator[ResearchProgressEvent, None]:
        """
        Start research on a lead in the background, yielding progress events.

        Research runs as a background task so it completes even if the client
        disconnects. Events are streamed via an asyncio.Queue.

        Args:
            lead_id: Lead to research
            request: Research configuration

        Yields:
            ResearchProgressEvent for SSE streaming
        """
        lead_id_str = str(lead_id)

        # Check if research is already running for this lead
        if lead_id_str in _background_research:
            existing_task = _background_research[lead_id_str]
            if not existing_task.done():
                # Research already in progress - connect to existing queue
                logger.info(f"Connecting to existing research for lead {lead_id}")
                queue = _research_queues.get(lead_id_str)
                if queue:
                    yield ResearchProgressEvent(
                        event_type="reconnect",
                        message="Reconnected to ongoing research",
                    )
                    # Stream events from existing queue
                    async for event in self._stream_from_queue(queue):
                        yield event
                    return

        # Get lead
        lead = await self.data.get_lead(lead_id)
        if not lead:
            yield ResearchProgressEvent(event_type="error", message=f"Lead {lead_id} not found")
            return

        # Do not re-run a finished report unless the client explicitly asks (force_refresh).
        estatus = getattr(lead, "enrichment_status", None)
        estatus_val = getattr(estatus, "value", estatus)
        if estatus_val == EnrichmentStatus.COMPLETED.value and not getattr(
            request, "force_refresh", False
        ):
            yield ResearchProgressEvent(
                event_type="complete",
                message="Research already complete — open the scouting report, or re-run with force_refresh.",
                data={"skipped": True, "already_complete": True},
            )
            return

        # Create event queue for this research
        queue: asyncio.Queue = asyncio.Queue()
        _research_queues[lead_id_str] = queue

        # Start background task
        task = asyncio.create_task(self._run_research_background(lead_id, lead, request, queue))
        _background_research[lead_id_str] = task

        # Stream events from queue
        async for event in self._stream_from_queue(queue):
            yield event

    async def start_social_research(
        self, lead_id: UUID, social_request: SocialResearchRequest
    ) -> AsyncGenerator[ResearchProgressEvent, None]:
        """Run social aggregation + emotion fusion, then deep research with social_emotion_context."""
        lead_id_str = str(lead_id)

        if lead_id_str in _background_research:
            existing_task = _background_research[lead_id_str]
            if not existing_task.done():
                queue = _research_queues.get(lead_id_str)
                if queue:
                    yield ResearchProgressEvent(
                        event_type="reconnect",
                        message="Reconnected to ongoing research",
                    )
                    async for event in self._stream_from_queue(queue):
                        yield event
                    return

        lead = await self.data.get_lead(lead_id)
        if not lead:
            yield ResearchProgressEvent(event_type="error", message=f"Lead {lead_id} not found")
            return

        queue: asyncio.Queue = asyncio.Queue()
        _research_queues[lead_id_str] = queue
        task = asyncio.create_task(
            self._run_social_enriched_research_background(lead_id, lead, queue, social_request)
        )
        _background_research[lead_id_str] = task

        async for event in self._stream_from_queue(queue):
            yield event

    async def _stream_from_queue(
        self, queue: asyncio.Queue
    ) -> AsyncGenerator[ResearchProgressEvent, None]:
        """Stream events from a queue until complete or error."""
        print("[ENGINE] _stream_from_queue started, waiting for events")
        while True:
            try:
                # Wait for next event with timeout
                event = await asyncio.wait_for(queue.get(), timeout=300)  # 5 min timeout
                yield event

                # Check for terminal events
                if event.event_type in ("complete", "error"):
                    break

            except asyncio.TimeoutError:
                yield ResearchProgressEvent(event_type="error", message="Research timed out")
                break

    async def _execute_orchestrator_research(
        self,
        lead_id: UUID,
        lead: LeadResponse,
        request: ResearchRequest,
        queue: asyncio.Queue,
        social_emotion_context: Optional[Dict[str, Any]] = None,
    ) -> None:
        lead_id_str = str(lead_id)
        orchestrator = ResearchOrchestrator()
        self._active_research[lead_id_str] = orchestrator
        start_time = datetime.utcnow()

        try:
            logger.info("=== Creating orchestrator.research() generator ===")
            async for event in orchestrator.research(
                name=lead.full_name,
                company=lead.company_name,
                email=lead.email,
                linkedin_url=lead.linkedin_url,
                mode=getattr(request, "mode", "light"),
                job_title=lead.job_title,
                website=getattr(lead, "website", None),
                social_emotion_context=social_emotion_context,
            ):
                logger.info(f"=== Research event: {event.event_type} - {event.message} ===")
                await queue.put(
                    ResearchProgressEvent(
                        event_type=event.event_type,
                        agent_name=event.agent_name,
                        message=event.message,
                        data=event.data,
                    )
                )

            report_data = orchestrator.get_report()
            logger.info(f"=== REPORT DATA KEYS: {report_data.keys()} ===")
            duration_ms = int((datetime.utcnow() - start_time).total_seconds() * 1000)

            await self.data.save_scouting_report(
                lead_id=lead_id, report_data=report_data, duration_ms=duration_ms
            )
            await self.data.update_lead_status(lead_id, EnrichmentStatus.COMPLETED)

            try:
                from app.database import get_db_session
                from app.models import Lead
                from hatch.notifications.rep_inbox import notify_rep_research_ready

                with get_db_session() as db:
                    lead_row = db.query(Lead).filter(Lead.id == lead_id).first()
                    if lead_row and lead_row.user_id:
                        from app.models.profiles import Profile

                        rep = db.query(Profile).filter(Profile.id == lead_row.user_id).first()
                        if rep:
                            name_parts = [
                                x for x in (lead_row.first_name, lead_row.last_name) if x
                            ]
                            person = " ".join(name_parts) if name_parts else None
                            if person and lead_row.company_name:
                                headline = f"Research ready: {person} at {lead_row.company_name}"
                            elif person:
                                headline = f"Research ready: {person}"
                            elif lead_row.company_name:
                                headline = f"Research ready: {lead_row.company_name}"
                            else:
                                headline = "Lead research ready"
                            notify_rep_research_ready(
                                db,
                                rep_profile=rep,
                                lead_id=str(lead_id),
                                headline=headline,
                            )
                            db.commit()
            except Exception:
                logger.exception("Failed to push research_ready notification lead=%s", lead_id)

            await queue.put(
                ResearchProgressEvent(
                    event_type="complete",
                    message="Research complete",
                    data={
                        "duration_ms": duration_ms,
                        "confidence": report_data.get("confidence_score", 0),
                    },
                )
            )
            logger.info(f"Research completed for lead {lead_id} in {duration_ms}ms")

        except Exception as e:
            logger.error(f"Research failed for lead {lead_id}: {e}", exc_info=True)
            await self.data.update_lead_status(lead_id, EnrichmentStatus.FAILED)
            await queue.put(
                ResearchProgressEvent(event_type="error", message=f"Research failed: {str(e)}")
            )

        finally:
            self._active_research.pop(lead_id_str, None)
            _background_research.pop(lead_id_str, None)
            await asyncio.sleep(60)
            _research_queues.pop(lead_id_str, None)

    async def _run_research_background(
        self,
        lead_id: UUID,
        lead: LeadResponse,
        request: ResearchRequest,
        queue: asyncio.Queue,
    ):
        lead_id_str = str(lead_id)
        await self.data.update_lead_status(lead_id, EnrichmentStatus.IN_PROGRESS)
        print(f"[ENGINE] RESEARCH STARTING for {lead.full_name}")
        await queue.put(
            ResearchProgressEvent(
                event_type="start", message=f"Starting research on {lead.full_name}"
            )
        )
        print("[ENGINE] Start event put into queue")
        await self._execute_orchestrator_research(lead_id, lead, request, queue, None)

    async def _run_social_enriched_research_background(
        self,
        lead_id: UUID,
        lead: LeadResponse,
        queue: asyncio.Queue,
        social_request: SocialResearchRequest,
    ) -> None:
        lead_id_str = str(lead_id)
        await self.data.update_lead_status(lead_id, EnrichmentStatus.IN_PROGRESS)
        await queue.put(
            ResearchProgressEvent(
                event_type="start",
                message=f"Social intelligence pipeline for {lead.full_name}",
            )
        )

        try:
            from dataclasses import asdict

            from app.ai.personality_analyzer import PersonalityAnalyzer
            from app.database import get_db_session
            from app.models import Persona, PersonalityProfile
            from app.services.emotion.extractor import SocialEmotionExtractor
            from app.services.emotion.service import EmotionProfileService
            from app.services.gender.resolver import GenderResolver
            from app.services.personality.ocean_fuser import OCEANFuser
            from app.services.social.aggregator import SocialDataAggregator

            agg = SocialDataAggregator()
            profile = await agg.aggregate(
                lead,
                location=social_request.location,
                age=social_request.age,
                twitter_handle=social_request.twitter_handle,
                instagram_handle=social_request.instagram_handle,
            )
            EmotionProfileService.save_snapshot(lead_id, profile.to_jsonable())

            await queue.put(
                ResearchProgressEvent(
                    event_type="knowledge",
                    message="Social aggregation complete; extracting emotion profile",
                )
            )

            extractor = SocialEmotionExtractor()
            ep = await extractor.extract(profile)
            eid = EmotionProfileService.upsert_emotion_profile(lead_id, ep)

            gender = GenderResolver().resolve(profile, lead)

            scouting_report = None
            from app.models import ScoutingReport

            with get_db_session() as db:
                sr = db.query(ScoutingReport).filter(ScoutingReport.lead_id == lead_id).first()
                if sr:
                    scouting_report = {
                        "personality_profile": sr.personality_profile or {},
                        "professional": sr.professional_background or {},
                        "executive_summary": sr.executive_summary,
                    }

            lead_dict = {
                "full_name": lead.full_name,
                "job_title": lead.job_title,
                "company_name": lead.company_name,
                "linkedin_url": lead.linkedin_url,
            }
            analyzer = PersonalityAnalyzer(provider="openai")
            p_res = await analyzer.analyze_lead(lead_dict, scouting_report)
            analyzer_big5 = {
                "openness": float(p_res.big5.openness),
                "conscientiousness": float(p_res.big5.conscientiousness),
                "extraversion": float(p_res.big5.extraversion),
                "agreeableness": float(p_res.big5.agreeableness),
                "neuroticism": float(p_res.big5.neuroticism),
            }

            engine_big5 = None
            with get_db_session() as db:
                pp = (
                    db.query(PersonalityProfile)
                    .filter(PersonalityProfile.lead_id == lead_id)
                    .first()
                )
                if pp and pp.openness is not None:
                    engine_big5 = {
                        "openness": float(pp.openness),
                        "conscientiousness": float(pp.conscientiousness or 50),
                        "extraversion": float(pp.extraversion or 50),
                        "agreeableness": float(pp.agreeableness or 50),
                        "neuroticism": float(pp.neuroticism or 50),
                    }

            fused = OCEANFuser().fuse(
                analyzer_big5=analyzer_big5,
                engine_big5=engine_big5,
                emotion=ep,
                social=profile,
            )
            fused_line = ", ".join(f"{k[0].upper()}={v:.0f}" for k, v in fused.items())

            with get_db_session() as db:
                persona = (
                    db.query(Persona)
                    .filter(
                        Persona.source_lead_id == lead_id,
                        Persona.is_active == True,  # noqa: E712
                    )
                    .order_by(Persona.updated_at.desc())
                    .first()
                )
                if persona:
                    persona.big5_traits = fused
                    persona.emotion_profile_id = eid
                    persona.vad_valence = ep.valence
                    persona.vad_arousal = ep.arousal
                    persona.vad_dominance = ep.dominance
                    persona.dominant_emotion = ep.dominant_emotion
                    persona.emotion_trajectory = [asdict(b) for b in ep.emotion_trajectory]
                    if gender.gender == "nonbinary":
                        persona.gender = "non-binary"
                    elif gender.gender in ("male", "female"):
                        persona.gender = gender.gender
                    db.commit()

            ctx: Dict[str, Any] = {
                "valence": ep.valence,
                "arousal": ep.arousal,
                "dominance": ep.dominance,
                "dominant_emotion": ep.dominant_emotion,
                "fused_ocean_line": fused_line,
            }

            await queue.put(
                ResearchProgressEvent(
                    event_type="plan_start",
                    message="Starting deep research with social emotion context",
                )
            )

            req = ResearchRequest(mode=social_request.mode or "deep")
            await self._execute_orchestrator_research(lead_id, lead, req, queue, ctx)

        except Exception as e:
            logger.error(f"Social research failed for lead {lead_id}: {e}", exc_info=True)
            await self.data.update_lead_status(lead_id, EnrichmentStatus.FAILED)
            await queue.put(
                ResearchProgressEvent(
                    event_type="error", message=f"Social research failed: {str(e)}"
                )
            )
            self._active_research.pop(lead_id_str, None)
            _background_research.pop(lead_id_str, None)
            await asyncio.sleep(60)
            _research_queues.pop(lead_id_str, None)

    async def get_research_status(self, lead_id: UUID) -> ResearchStatusResponse:
        """Get status of ongoing or completed research"""
        lead = await self.data.get_lead(lead_id)
        if not lead:
            return ResearchStatusResponse(
                lead_id=lead_id, status=EnrichmentStatus.FAILED, progress_percent=0
            )

        # Check if actively researching
        orchestrator = self._active_research.get(str(lead_id))
        if orchestrator and orchestrator.plan:
            completed = sum(1 for a in orchestrator.plan.agents if a.status == "completed")
            total = len(orchestrator.plan.agents)
            running = next(
                (a.name for a in orchestrator.plan.agents if a.status == "running"),
                None,
            )

            return ResearchStatusResponse(
                lead_id=lead_id,
                status=EnrichmentStatus.IN_PROGRESS,
                progress_percent=int((completed / total) * 100) if total > 0 else 0,
                current_agent=running,
                agents_completed=completed,
                agents_total=total,
            )

        # Return from database status
        return ResearchStatusResponse(
            lead_id=lead_id,
            status=EnrichmentStatus(lead.enrichment_status),
            progress_percent=100 if lead.enrichment_status == "completed" else 0,
        )

    # =========================================================================
    # SCOUTING REPORT OPERATIONS
    # =========================================================================

    async def get_scouting_report(self, lead_id: UUID) -> Optional[ScoutingReportResponse]:
        """Get the scouting report for a lead"""
        return await self.data.get_scouting_report(lead_id)

    async def delete_scouting_report(self, lead_id: UUID) -> bool:
        """Delete a scouting report (allows re-research)"""
        success = await self.data.delete_scouting_report(lead_id)
        if success:
            await self.data.update_lead_status(lead_id, EnrichmentStatus.PENDING)
        return success
