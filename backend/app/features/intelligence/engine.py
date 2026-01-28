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

    async def update_lead(
        self, lead_id: UUID, updates: LeadUpdate
    ) -> Optional[LeadResponse]:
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
            yield ResearchProgressEvent(
                event_type="error", message=f"Lead {lead_id} not found"
            )
            return

        # Create event queue for this research
        queue: asyncio.Queue = asyncio.Queue()
        _research_queues[lead_id_str] = queue

        # Start background task
        task = asyncio.create_task(
            self._run_research_background(lead_id, lead, request, queue)
        )
        _background_research[lead_id_str] = task

        # Stream events from queue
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
                event = await asyncio.wait_for(
                    queue.get(), timeout=300
                )  # 5 min timeout
                yield event

                # Check for terminal events
                if event.event_type in ("complete", "error"):
                    break

            except asyncio.TimeoutError:
                yield ResearchProgressEvent(
                    event_type="error", message="Research timed out"
                )
                break

    async def _run_research_background(
        self,
        lead_id: UUID,
        lead: LeadResponse,
        request: ResearchRequest,
        queue: asyncio.Queue,
    ):
        """
        Run research in the background, pushing events to the queue.

        This runs independently of the HTTP connection, ensuring research
        completes even if the client disconnects.
        """
        lead_id_str = str(lead_id)

        # Update status
        await self.data.update_lead_status(lead_id, EnrichmentStatus.IN_PROGRESS)

        print(f"[ENGINE] RESEARCH STARTING for {lead.full_name}")
        await queue.put(
            ResearchProgressEvent(
                event_type="start", message=f"Starting research on {lead.full_name}"
            )
        )
        print("[ENGINE] Start event put into queue")

        # Create orchestrator
        orchestrator = ResearchOrchestrator()
        self._active_research[lead_id_str] = orchestrator

        start_time = datetime.utcnow()

        try:
            logger.info(f"=== Creating orchestrator.research() generator ===")
            # Run research
            async for event in orchestrator.research(
                name=lead.full_name,
                company=lead.company_name,
                email=lead.email,
                linkedin_url=lead.linkedin_url,
            ):
                logger.info(
                    f"=== Research event: {event.event_type} - {event.message} ==="
                )
                await queue.put(
                    ResearchProgressEvent(
                        event_type=event.event_type,
                        agent_name=event.agent_name,
                        message=event.message,
                        data=event.data,
                    )
                )

            # Get report from orchestrator
            report_data = orchestrator.get_report()

            # Log what we're saving
            logger.info(f"=== REPORT DATA KEYS: {report_data.keys()} ===")
            logger.info(
                f"=== PROFESSIONAL: {report_data.get('professional_background', {})} ==="
            )
            logger.info(
                f"=== PERSONALITY: {report_data.get('personality_profile', {})} ==="
            )
            logger.info(
                f"=== CONVERSATION: {report_data.get('conversation_starters', {})} ==="
            )

            # Calculate duration
            duration_ms = int((datetime.utcnow() - start_time).total_seconds() * 1000)

            # Save scouting report
            await self.data.save_scouting_report(
                lead_id=lead_id, report_data=report_data, duration_ms=duration_ms
            )

            # Update lead status
            await self.data.update_lead_status(lead_id, EnrichmentStatus.COMPLETED)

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
                ResearchProgressEvent(
                    event_type="error", message=f"Research failed: {str(e)}"
                )
            )

        finally:
            # Cleanup
            self._active_research.pop(lead_id_str, None)
            _background_research.pop(lead_id_str, None)
            # Keep queue briefly for reconnections, then clean up
            await asyncio.sleep(60)  # Keep for 1 minute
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
            completed = sum(
                1 for a in orchestrator.plan.agents if a.status == "completed"
            )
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

    async def get_scouting_report(
        self, lead_id: UUID
    ) -> Optional[ScoutingReportResponse]:
        """Get the scouting report for a lead"""
        return await self.data.get_scouting_report(lead_id)

    async def delete_scouting_report(self, lead_id: UUID) -> bool:
        """Delete a scouting report (allows re-research)"""
        success = await self.data.delete_scouting_report(lead_id)
        if success:
            await self.data.update_lead_status(lead_id, EnrichmentStatus.PENDING)
        return success
