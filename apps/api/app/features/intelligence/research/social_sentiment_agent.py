"""
Injects social + emotion summaries into KnowledgeBase (no Gemini loop).
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING, Any, AsyncGenerator, Dict, Optional

if TYPE_CHECKING:
    from .orchestrator import ResearchOrchestrator

logger = logging.getLogger(__name__)


async def run_social_sentiment_injection(
    orchestrator: "ResearchOrchestrator",
) -> AsyncGenerator[Any, None]:
    from .orchestrator import ResearchEvent

    ctx: Optional[Dict[str, Any]] = getattr(orchestrator, "social_emotion_context", None)
    if not ctx:
        return
    yield ResearchEvent(
        "agent_start",
        agent_name="social_sentiment_agent",
        message="Injecting social emotion knowledge",
    )
    try:
        v = ctx.get("valence")
        a = ctx.get("arousal")
        d = ctx.get("dominance")
        dom = ctx.get("dominant_emotion")
        if v is not None:
            orchestrator.knowledge_base.add_simple(
                category="social_emotion",
                key="valence_baseline",
                value=f"Valence score from social content: {float(v):.2f}",
                confidence=0.85,
                source_type="inference",
                agent="social_sentiment_agent",
            )
        if dom:
            orchestrator.knowledge_base.add_simple(
                category="social_emotion",
                key="dominant_emotion",
                value=f"Dominant emotion label: {dom}",
                confidence=0.80,
                source_type="inference",
                agent="social_sentiment_agent",
            )
        if ctx.get("fused_ocean_line"):
            orchestrator.knowledge_base.add_simple(
                category="personality",
                key="ocean_social_adjustment",
                value=str(ctx["fused_ocean_line"]),
                confidence=0.75,
                source_type="inference",
                agent="social_sentiment_agent",
            )
        if v is not None and a is not None and d is not None:
            orchestrator.knowledge_base.add_simple(
                category="social_emotion",
                key="vad_summary",
                value=f"VAD (valence/arousal/dominance): {float(v):.2f} / {float(a):.2f} / {float(d):.2f}",
                confidence=0.82,
                source_type="inference",
                agent="social_sentiment_agent",
            )
    except Exception as e:
        logger.warning("social_sentiment_agent.failed", extra={"error": str(e)})
        yield ResearchEvent(
            "error",
            agent_name="social_sentiment_agent",
            message=str(e),
        )
        return

    yield ResearchEvent(
        "agent_complete",
        agent_name="social_sentiment_agent",
        message="Social emotion knowledge injected",
    )
