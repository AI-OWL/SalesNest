"""Hatch AI business logic."""

import json
import logging
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.database import get_db_session
from app.features.hatch_admin.monitoring_service import HatchMonitoringService
from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig

from .llm import openai_chat_json, openai_chat_text, perplexity_company_brief
from .schemas import (
    EnrichCompanyResponse,
    InsightCard,
    InsightsResponse,
    NewsItem,
    RepAnalysisResponse,
)

logger = logging.getLogger(__name__)


async def enrich_company(company_name: str, website: Optional[str]) -> EnrichCompanyResponse:
    try:
        brief = await perplexity_company_brief(company_name, website)
    except Exception as e:
        logger.warning("Perplexity enrich failed: %s", e)
        brief = ""

    if not brief.strip():
        return EnrichCompanyResponse(
            description="",
            value_props="",
            recent_news=[],
            risk_signals=[],
            raw_summary="",
        )

    try:
        parsed = await openai_chat_json(
            "Return only valid JSON. No markdown.",
            f"""Structure this company research into JSON:
{brief[:14000]}

Schema:
{{
  "description": "string",
  "value_props": "string",
  "recent_news": [{{"title":"string","url":"string","summary":"string"}}],
  "risk_signals": ["string"]
}}
Max 5 news, max 5 risks. Use \"\" for unknown urls.""",
        )
    except Exception as e:
        logger.warning("OpenAI structure enrich failed: %s", e)
        return EnrichCompanyResponse(
            description=brief[:4000],
            value_props="",
            recent_news=[],
            risk_signals=[],
            raw_summary=brief,
        )

    news_raw = parsed.get("recent_news") or []
    news: List[NewsItem] = []
    for n in news_raw[:5]:
        if isinstance(n, dict):
            news.append(
                NewsItem(
                    title=str(n.get("title", ""))[:300],
                    url=str(n.get("url", ""))[:2000],
                    summary=str(n.get("summary", ""))[:500],
                )
            )

    risks = [str(x)[:500] for x in (parsed.get("risk_signals") or [])[:5]]

    return EnrichCompanyResponse(
        description=str(parsed.get("description", ""))[:8000],
        value_props=str(parsed.get("value_props", ""))[:4000],
        recent_news=news,
        risk_signals=risks,
        raw_summary=brief[:8000],
    )


async def improve_text(text: str, context: str) -> str:
    return await openai_chat_text(
        "You tighten B2B sales copy. Preserve meaning; improve clarity and punch. No markdown unless already present.",
        f"Context:\n{context[:6000]}\n\nText to improve:\n{text[:20000]}",
        temperature=0.4,
    )


def _dna_config_snapshot(org_id: UUID) -> Dict[str, Any]:
    with get_db_session() as db:
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first()
        cfg = db.query(HatchConfig).filter(HatchConfig.organization_id == org_id).first()
        out: Dict[str, Any] = {}
        if dna:
            out["dna"] = {
                "company_name": dna.company_name,
                "industry": dna.industry,
                "description": dna.company_description,
                "icp": dna.icp_description,
                "roles": dna.prospect_roles,
            }
        if cfg:
            out["config"] = {
                "objections": cfg.common_objections,
                "scenarios": cfg.common_buying_scenarios,
                "product": (cfg.product_description or "")[:2000],
            }
        return out


async def owner_insights(org_id: UUID) -> InsightsResponse:
    snap = _dna_config_snapshot(org_id)
    mon = HatchMonitoringService()
    progress = mon.get_all_reps_progress(org_id)
    payload = {
        "team": {
            "enrolled": progress.total_enrolled,
            "completed": progress.total_completed,
            "graduated": progress.total_graduated,
            "reps": [
                {
                    "email": r.email,
                    "name": r.full_name,
                    "progress": r.progress_percent,
                    "avg_score": r.avg_score,
                }
                for r in progress.reps[:50]
            ],
        },
        "company": snap,
    }
    try:
        data = await openai_chat_json(
            "You are a sales enablement analyst. Return JSON only.",
            f"""Given Hatch training telemetry, produce 3-5 coaching insights for the owner.

Data:
{json.dumps(payload, default=str)[:12000]}

Return JSON {{"insights":[{{"type":"warning|success|info","headline":"","explanation":"","suggested_action":""}}]}}""",
        )
    except Exception as e:
        logger.error("insights llm failed: %s", e)
        return InsightsResponse(
            insights=[
                InsightCard(
                    type="info",
                    headline="Connect your data",
                    explanation="AI insights need team enrollment and completed modules. Invite reps and publish a course.",
                    suggested_action="Open Invite step",
                )
            ]
        )

    items: List[InsightCard] = []
    for row in (data.get("insights") or [])[:6]:
        if not isinstance(row, dict):
            continue
        t = row.get("type", "info")
        if t not in ("warning", "success", "info"):
            t = "info"
        items.append(
            InsightCard(
                type=t,
                headline=str(row.get("headline", "Insight"))[:200],
                explanation=str(row.get("explanation", ""))[:500],
                suggested_action=(str(row.get("suggested_action", ""))[:200] or None),
            )
        )
    return InsightsResponse(insights=items or [])


async def rep_analysis(org_id: UUID, user_id: str) -> RepAnalysisResponse:
    mon = HatchMonitoringService()
    detail = mon.get_rep_detailed_progress(org_id, user_id)
    if not detail:
        return RepAnalysisResponse()

    payload = detail.model_dump(mode="json")
    try:
        data = await openai_chat_json(
            "You coach sales managers. JSON only.",
            f"""Rep progress:
{json.dumps(payload, default=str)[:12000]}

Return JSON {{"strengths":[],"growth_areas":[],"recommendations":[]}} (3-5 bullets each where possible).""",
        )
    except Exception as e:
        logger.error("rep analysis failed: %s", e)
        return RepAnalysisResponse(
            strengths=["Complete more modules to unlock AI coaching notes."],
            growth_areas=[],
            recommendations=["Assign a focused objection drill."],
        )

    return RepAnalysisResponse(
        strengths=[str(x) for x in (data.get("strengths") or [])[:8]],
        growth_areas=[str(x) for x in (data.get("growth_areas") or [])[:8]],
        recommendations=[str(x) for x in (data.get("recommendations") or [])[:8]],
    )
