"""Publish approved workplace intelligence to Company DNA and Hatch draft modules."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.database import get_db_session
from app.models.company_dna import CompanyDna
from app.models.hatch_courses import HatchCourse
from app.models.hatch_modules import HatchModule
from app.models.workplace_curriculum_proposals import WorkplaceCurriculumProposal
from app.models.workplace_evidence_ledgers import WorkplaceEvidenceLedger
from app.models.workplace_signals import WorkplaceSignal

logger = logging.getLogger(__name__)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _extract_workplace_insights(summary_signals: Dict[str, Any]) -> Dict[str, Any]:
    """Surface patterns, mistakes, problems, objections for Company DNA + reps."""
    patterns = summary_signals.get("patterns") or {}
    mistakes = summary_signals.get("mistakes") or {}
    problems = summary_signals.get("problems") or {}

    objections: List[str] = []
    for item in (mistakes.get("items") or [])[:12]:
        if isinstance(item, dict):
            summary = str(item.get("summary") or "").strip()
            if summary:
                objections.append(summary)

    themes: List[str] = []
    for cluster in (patterns.get("clusters") or [])[:8]:
        if isinstance(cluster, dict):
            title = str(cluster.get("title") or "").strip()
            if title:
                themes.append(title)

    blockers: List[str] = []
    for item in (problems.get("items") or [])[:8]:
        if isinstance(item, dict):
            blocker = str(item.get("dynamic_blocker") or "").strip()
            if blocker:
                blockers.append(blocker)

    practice_links = summary_signals.get("practice_links") or {}
    links = practice_links.get("links") if isinstance(practice_links, dict) else []

    return {
        "themes": themes,
        "objections_from_workplace": objections,
        "urgent_blockers": blockers,
        "mistake_count": len(mistakes.get("items") or []),
        "problem_count": len(problems.get("items") or []),
        "practice_links": links[:10] if isinstance(links, list) else [],
    }


async def _generate_module_content(
    *,
    course_id: UUID,
    organization_id: UUID,
    module_ids: List[UUID],
) -> None:
    if not module_ids:
        return
    try:
        from app.features.hatch_courses.ai_content_generator import ContentGenerator

        generator = ContentGenerator(course_id, organization_id)
        for mod_id in module_ids:
            try:
                await generator.generate_content(module_id=mod_id)
                logger.info(
                    "workplace_module_content_generated course=%s module=%s",
                    course_id,
                    mod_id,
                )
            except Exception:
                logger.exception("workplace_module_content_failed module=%s", mod_id)
    except Exception:
        logger.exception("workplace_content_generator_init_failed course=%s", course_id)


def _persist_approved_rows(
    *,
    db: Any,
    organization_id: UUID,
    run_id: UUID,
    summary_signals: Dict[str, Any],
    proposals: List[Dict[str, Any]],
) -> None:
    """Insert normalized signals + proposals only after admin approval."""
    patterns = summary_signals.get("patterns") or {}
    for cluster in patterns.get("clusters") or []:
        if not isinstance(cluster, dict):
            continue
        db.add(
            WorkplaceSignal(
                organization_id=organization_id,
                intelligence_run_id=run_id,
                signal_type="pattern",
                title=str(cluster.get("title") or "Theme")[:512],
                summary=str(cluster.get("summary") or ""),
                evidence_event_ids=list(cluster.get("event_ids") or []),
                metadata_json={"supporting_quotes": cluster.get("supporting_quotes") or []},
            )
        )

    mistakes = summary_signals.get("mistakes") or {}
    for item in mistakes.get("items") or []:
        if not isinstance(item, dict):
            continue
        db.add(
            WorkplaceSignal(
                organization_id=organization_id,
                intelligence_run_id=run_id,
                signal_type="mistake",
                title=str(item.get("error_type") or "Mistake")[:512],
                summary=str(item.get("summary") or ""),
                evidence_event_ids=list(item.get("evidence_event_ids") or []),
                metadata_json={"severity": item.get("severity")},
            )
        )

    problems = summary_signals.get("problems") or {}
    for item in problems.get("items") or []:
        if not isinstance(item, dict):
            continue
        db.add(
            WorkplaceSignal(
                organization_id=organization_id,
                intelligence_run_id=run_id,
                signal_type="problem",
                title=str(item.get("dynamic_blocker") or "Blocker")[:512],
                summary=str(item.get("dynamic_remediation") or ""),
                evidence_event_ids=list(item.get("evidence_event_ids") or []),
                metadata_json={"urgency": item.get("urgency")},
            )
        )

    for proposal in proposals[:12]:
        if not isinstance(proposal, dict):
            continue
        title = str(proposal.get("module_title") or "").strip()
        if not title:
            continue
        db.add(
            WorkplaceCurriculumProposal(
                organization_id=organization_id,
                intelligence_run_id=run_id,
                module_title=title[:512],
                target_skill_gap=str(proposal.get("target_skill_gap") or ""),
                outline_points=proposal.get("outline_points") or [],
                evidence_event_ids=list(proposal.get("evidence_event_ids") or []),
                status="approved",
                metadata_json={"source": "workplace_intelligence"},
            )
        )


def _persist_evidence_ledger_rows(
    *,
    db: Any,
    organization_id: UUID,
    run_id: UUID,
    summary_signals: Dict[str, Any],
    proposals: List[Dict[str, Any]],
    verification_report: Dict[str, Any],
) -> None:
    """Persist auditable claim-level evidence records after admin approval."""
    retrieval_path = ["workplace_events", "company_dna", "training_sessions"]

    def _add_claim(
        *,
        claim_type: str,
        claim_text: str,
        citations: List[str],
        confidence: Optional[float],
        supporting_evidence: List[Dict[str, Any]],
        metadata: Dict[str, Any],
    ) -> None:
        if not claim_text.strip():
            return
        db.add(
            WorkplaceEvidenceLedger(
                organization_id=organization_id,
                intelligence_run_id=run_id,
                claim_type=claim_type,
                claim_text=claim_text.strip(),
                citations=citations,
                confidence=confidence,
                verification_status="verified",
                retrieval_path=retrieval_path,
                supporting_evidence=supporting_evidence,
                contradictions=[],
                metadata_json=metadata,
            )
        )

    for cluster in (summary_signals.get("patterns") or {}).get("clusters") or []:
        if not isinstance(cluster, dict):
            continue
        citations = [str(x) for x in (cluster.get("event_ids") or []) if x is not None]
        supporting = [{"event_id": c} for c in citations]
        _add_claim(
            claim_type="pattern",
            claim_text=str(cluster.get("summary") or cluster.get("title") or ""),
            citations=citations,
            confidence=0.9 if citations else None,
            supporting_evidence=supporting,
            metadata={"title": cluster.get("title"), "supporting_quotes": cluster.get("supporting_quotes") or []},
        )

    for item in (summary_signals.get("mistakes") or {}).get("items") or []:
        if not isinstance(item, dict):
            continue
        citations = [str(x) for x in (item.get("evidence_event_ids") or []) if x is not None]
        supporting = [{"event_id": c} for c in citations]
        _add_claim(
            claim_type="mistake",
            claim_text=str(item.get("summary") or item.get("error_type") or ""),
            citations=citations,
            confidence=0.9 if citations else None,
            supporting_evidence=supporting,
            metadata={"severity": item.get("severity"), "error_type": item.get("error_type")},
        )

    for item in (summary_signals.get("problems") or {}).get("items") or []:
        if not isinstance(item, dict):
            continue
        citations = [str(x) for x in (item.get("evidence_event_ids") or []) if x is not None]
        supporting = [{"event_id": c} for c in citations]
        _add_claim(
            claim_type="problem",
            claim_text=str(item.get("dynamic_blocker") or item.get("dynamic_remediation") or ""),
            citations=citations,
            confidence=0.9 if citations else None,
            supporting_evidence=supporting,
            metadata={"urgency": item.get("urgency")},
        )

    for proposal in proposals[:12]:
        if not isinstance(proposal, dict):
            continue
        title = str(proposal.get("module_title") or "").strip()
        citations = [str(x) for x in (proposal.get("evidence_event_ids") or []) if x is not None]
        supporting = [{"event_id": c} for c in citations]
        _add_claim(
            claim_type="proposal",
            claim_text=title or str(proposal.get("target_skill_gap") or ""),
            citations=citations,
            confidence=0.92 if citations else None,
            supporting_evidence=supporting,
            metadata={
                "target_skill_gap": proposal.get("target_skill_gap"),
                "outline_points": proposal.get("outline_points") or [],
                "verification_report": verification_report or {},
            },
        )


async def maybe_publish_workplace_intelligence(
    *,
    organization_id: UUID,
    run_id: UUID,
    status: str,
    summary_signals: Dict[str, Any],
    coaching_patterns: Dict[str, Any],
) -> None:
    """After HITL approval, surface insights in Company DNA and Hatch draft modules."""
    if status != "completed":
        return

    decision = str(coaching_patterns.get("admin_decision") or "").lower()
    if decision in ("rejected", "reject", "discard", "deleted", "delete"):
        return

    proposals: List[Dict[str, Any]] = list(coaching_patterns.get("proposals") or [])
    if not proposals:
        return
    verification_report = dict(coaching_patterns.get("verification_report") or {})

    published_at = _utcnow().isoformat()
    extracted = _extract_workplace_insights(summary_signals)
    insight_payload = {
        "run_id": str(run_id),
        "published_at": published_at,
        "admin_decision": decision or "approved",
        "summary_signals": summary_signals,
        "proposals": proposals,
        **extracted,
    }

    created_module_ids: List[UUID] = []
    course_id: Optional[UUID] = None

    with get_db_session() as db:
        _persist_approved_rows(
            db=db,
            organization_id=organization_id,
            run_id=run_id,
            summary_signals=summary_signals,
            proposals=proposals,
        )
        _persist_evidence_ledger_rows(
            db=db,
            organization_id=organization_id,
            run_id=run_id,
            summary_signals=summary_signals,
            proposals=proposals,
            verification_report=verification_report,
        )

        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        if dna:
            insights = dict(dna.ai_insights or {})
            history = list(insights.get("workplace_intelligence_history") or [])
            history.append(insight_payload)
            insights["workplace_intelligence"] = insight_payload
            insights["workplace_intelligence_history"] = history[-12:]

            # Merge workplace-derived objections into DNA insights for rep coaching
            wp_objections = extracted.get("objections_from_workplace") or []
            if wp_objections:
                existing = list(insights.get("workplace_objections") or [])
                merged = existing + [o for o in wp_objections if o not in existing]
                insights["workplace_objections"] = merged[-24:]

            dna.ai_insights = insights

        course = (
            db.query(HatchCourse)
            .filter(
                HatchCourse.organization_id == organization_id,
                HatchCourse.status == "draft",
            )
            .order_by(HatchCourse.created_at.desc())
            .first()
        )
        if course:
            course_id = course.id
            max_order = (
                db.query(HatchModule.order_index)
                .filter(HatchModule.course_id == course.id)
                .order_by(HatchModule.order_index.desc())
                .first()
            )
            next_index = int(max_order[0] if max_order else 0)
            for proposal in proposals[:6]:
                title = str(proposal.get("module_title") or "Workplace coaching module").strip()
                if not title:
                    continue
                next_index += 1
                gap = str(proposal.get("target_skill_gap") or "").strip()
                outline = proposal.get("outline_points") or []
                description = gap or "Generated from workplace intelligence signals."
                if isinstance(outline, list) and outline:
                    description = f"{description}\n\nOutline:\n" + "\n".join(
                        f"- {str(x)}" for x in outline[:8]
                    )
                mod = HatchModule(
                    course_id=course.id,
                    title=title[:255],
                    description=description[:4000],
                    order_index=next_index,
                    is_required=False,
                    status="draft",
                    block_flow=["intro", "read", "quiz", "module_assessment"],
                    module_metadata={
                        "source": "workplace_intelligence",
                        "workplace_run_id": str(run_id),
                        "target_skill_gap": gap,
                        "outline_points": outline if isinstance(outline, list) else [],
                        "creation_brief": (
                            f"Workplace-derived coaching module. Skill gap: {gap}. "
                            f"Themes: {', '.join(extracted.get('themes') or [])[:500]}"
                        ),
                    },
                )
                db.add(mod)
                db.flush()
                created_module_ids.append(mod.id)

        db.flush()

    logger.info(
        "workplace_intelligence_published org=%s run=%s modules=%s",
        organization_id,
        run_id,
        len(created_module_ids),
    )

    if course_id and created_module_ids:
        asyncio.create_task(
            _generate_module_content(
                course_id=course_id,
                organization_id=organization_id,
                module_ids=created_module_ids,
            )
        )
