"""Admin extract / generate / review queue for adaptive review."""

from __future__ import annotations

import logging
from typing import Any, Optional
from uuid import UUID, uuid4

from sqlalchemy import text

from app.core.config import settings
from app.core.database import get_db_session
from app.models.adaptive_review import ArConcept, ArItemConcept, ArKnowledgeItem, ArQuestion
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_modules import HatchModule

from .llm.client import criticize_question, extract_items_from_lesson, generate_questions_for_item

logger = logging.getLogger(__name__)


class AdaptiveReviewAdminService:
    def extract_from_lesson(self, org_id: str, user_id: str, lesson_id: UUID) -> dict[str, Any]:
        with get_db_session() as db:
            module = db.get(HatchModule, lesson_id)
            if not module:
                raise ValueError("Lesson/module not found")
            course_id = module.course_id
            blocks = (
                db.query(HatchModuleContentBlock)
                .filter(HatchModuleContentBlock.module_id == lesson_id)
                .order_by(HatchModuleContentBlock.order_index.asc())
                .all()
            )
            parts: list[str] = []
            for b in blocks:
                title = b.title or ""
                content = b.content
                parts.append(f"{title}\n{content}")
            lesson_text = "\n\n".join(parts)[:12000] or (module.description or module.title or "")

        extracted = extract_items_from_lesson(
            lesson_text=lesson_text, user_id=user_id, org_id=org_id
        )
        if not extracted or extracted.insufficient_context:
            return {"created_items": 0, "created_concepts": 0, "insufficient_context": True}

        created_items = 0
        created_concepts = 0
        with get_db_session() as db:
            concept_ids: dict[str, UUID] = {}
            for name in extracted.concepts:
                existing = (
                    db.query(ArConcept)
                    .filter(
                        ArConcept.organization_id == org_id,
                        ArConcept.name == name,
                    )
                    .first()
                )
                if existing:
                    concept_ids[name] = existing.id
                else:
                    cid = uuid4()
                    db.add(
                        ArConcept(
                            id=cid,
                            organization_id=UUID(org_id),
                            course_id=course_id,
                            name=name,
                        )
                    )
                    concept_ids[name] = cid
                    created_concepts += 1

            for item in extracted.items:
                iid = uuid4()
                db.add(
                    ArKnowledgeItem(
                        id=iid,
                        organization_id=UUID(org_id),
                        course_id=course_id,
                        lesson_id=lesson_id,
                        title=item.title[:500],
                        source_text=item.source_text[:8000],
                        difficulty=item.difficulty,
                        status="draft",
                    )
                )
                created_items += 1
                for cname in item.concept_names:
                    cid = concept_ids.get(cname)
                    if cid:
                        db.add(ArItemConcept(item_id=iid, concept_id=cid))

        return {
            "created_items": created_items,
            "created_concepts": created_concepts,
            "insufficient_context": False,
        }

    def generate_questions(
        self, org_id: str, user_id: Optional[str], item_id: UUID
    ) -> dict[str, Any]:
        with get_db_session() as db:
            item = db.get(ArKnowledgeItem, item_id)
            if not item or str(item.organization_id) != str(org_id):
                raise ValueError("Item not found")
            title = item.title
            source = item.source_text

        formats = ["mcq_single", "true_false", "fill_blank", "short_text", "scenario_choice"]
        gen = generate_questions_for_item(
            title=title,
            source_text=source,
            formats=formats,
            user_id=user_id,
            org_id=org_id,
        )
        if not gen or gen.insufficient_context:
            return {"created": 0, "rejected": 0, "insufficient_context": True}

        auto = bool(getattr(settings, "AUTO_APPROVE_LLM_QUESTIONS", False))
        created = 0
        rejected = 0
        with get_db_session() as db:
            for q in gen.questions:
                critic = criticize_question(
                    question=q.model_dump(),
                    source_text=source,
                    user_id=user_id,
                    org_id=org_id,
                )
                quality = float(critic.quality_score) if critic else 0.5
                reject = bool(critic.reject) if critic else quality < 0.7
                if reject or quality < 0.7:
                    status = "rejected"
                    rejected += 1
                else:
                    status = "approved" if auto else "pending"
                    created += 1
                db.add(
                    ArQuestion(
                        id=uuid4(),
                        item_id=item_id,
                        format=q.format,
                        prompt=q.prompt,
                        payload=q.payload or {},
                        explanation=q.explanation,
                        difficulty=q.difficulty,
                        source="llm",
                        review_status=status,
                        quality_score=quality,
                    )
                )
        return {"created": created, "rejected": rejected, "insufficient_context": False}

    def list_questions(
        self,
        org_id: str,
        *,
        review_status: Optional[str] = "pending",
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        with get_db_session() as db:
            q = (
                db.query(ArQuestion, ArKnowledgeItem)
                .join(ArKnowledgeItem, ArKnowledgeItem.id == ArQuestion.item_id)
                .filter(ArKnowledgeItem.organization_id == org_id)
            )
            if review_status:
                q = q.filter(ArQuestion.review_status == review_status)
            rows = q.order_by(ArQuestion.created_at.desc()).limit(limit).all()
            return [
                {
                    "id": str(question.id),
                    "item_id": str(question.item_id),
                    "item_title": item.title,
                    "format": question.format,
                    "prompt": question.prompt,
                    "payload": question.payload,
                    "explanation": question.explanation,
                    "quality_score": question.quality_score,
                    "review_status": question.review_status,
                    "source": question.source,
                    "source_text": item.source_text,
                }
                for question, item in rows
            ]

    def patch_question(
        self,
        org_id: str,
        question_id: UUID,
        *,
        review_status: Optional[str] = None,
        prompt: Optional[str] = None,
        payload: Optional[dict[str, Any]] = None,
        explanation: Optional[str] = None,
    ) -> dict[str, Any]:
        with get_db_session() as db:
            row = (
                db.query(ArQuestion, ArKnowledgeItem)
                .join(ArKnowledgeItem, ArKnowledgeItem.id == ArQuestion.item_id)
                .filter(ArQuestion.id == question_id, ArKnowledgeItem.organization_id == org_id)
                .first()
            )
            if not row:
                raise ValueError("Question not found")
            question, _item = row
            if review_status:
                if review_status not in ("pending", "approved", "rejected"):
                    raise ValueError("Invalid review_status")
                question.review_status = review_status
            if prompt is not None:
                question.prompt = prompt
            if payload is not None:
                question.payload = payload
            if explanation is not None:
                question.explanation = explanation
            return {
                "id": str(question.id),
                "review_status": question.review_status,
            }

    def question_analytics(self, org_id: str, limit: int = 100) -> list[dict[str, Any]]:
        with get_db_session() as db:
            rows = (
                db.execute(
                    text(
                        """
                    SELECT q.id, q.format, q.prompt, q.quality_score,
                           COUNT(a.id) AS attempts,
                           AVG(CASE WHEN a.correct THEN 1.0 ELSE 0.0 END) AS accuracy,
                           PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY a.response_ms)
                             FILTER (WHERE a.response_ms IS NOT NULL) AS median_ms
                    FROM ar_questions q
                    JOIN ar_knowledge_items ki ON ki.id = q.item_id
                    LEFT JOIN ar_attempts a ON a.question_id = q.id
                    WHERE ki.organization_id = :org
                    GROUP BY q.id
                    ORDER BY attempts DESC
                    LIMIT :lim
                    """
                    ),
                    {"org": org_id, "lim": limit},
                )
                .mappings()
                .all()
            )
            out = []
            for r in rows:
                acc = float(r["accuracy"] or 0)
                flag = None
                if r["attempts"] and int(r["attempts"]) >= 10:
                    if acc > 0.98:
                        flag = "too_easy"
                    elif acc < 0.20:
                        flag = "too_hard"
                out.append(
                    {
                        "id": str(r["id"]),
                        "format": r["format"],
                        "prompt": r["prompt"],
                        "attempts": int(r["attempts"] or 0),
                        "accuracy": acc,
                        "median_response_ms": r["median_ms"],
                        "quality_score": r["quality_score"],
                        "flag": flag,
                    }
                )
            return out
