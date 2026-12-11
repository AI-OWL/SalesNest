"""Grade + record lesson_sequence practice/check answers; per-key-point performance."""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional, Sequence
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.hatch_ai.llm import openai_chat_json
from app.features.hatch_courses.context_builder import build_company_context
from app.features.hatch_courses.lesson_sequence import (
    content_terms,
    find_step,
    grade_choice_answer,
    is_lesson_sequence_block,
)
from app.features.hatch_learning.so_what_grade import looks_like_gibberish
from app.models.hatch_lesson_step_attempts import HatchLessonStepAttempt
from app.models.hatch_module_content_blocks import HatchModuleContentBlock

logger = logging.getLogger(__name__)

OPEN_PASS_SCORE = 70
# First-attempt accuracy below this marks a key point as a weak area.
WEAK_ACCURACY = 0.6
_DNA_CHARS = 6000

_OPEN_SYSTEM = """You grade a sales rep's written answer to one practice scenario.

Grade ONLY against the CRITERIA, the KEY POINT being practiced, and COMPANY_DNA.
Pass only if the answer meets most criteria with specifics a rep could actually say.
Fail gibberish, restating the prompt, generic fluff ("build rapport", "add value"),
or claims that contradict COMPANY_DNA. When in doubt, fail and coach.

Tone: a friendly coach beside them. Second person. No em dashes.

Return STRICT JSON:
{
  "passed": bool,
  "score": int 0-100,
  "feedback": "1-2 short sentences on what worked or what is missing",
  "tip": "one concrete rewrite idea if failed, else empty string",
  "criteria_met": ["criteria text that the answer meets"]
}
"""


def _clip(text: str, limit: int) -> str:
    t = (text or "").strip()
    return t if len(t) <= limit else t[:limit].rsplit(" ", 1)[0]


def heuristic_open_grade(*, answer: str, criteria: Sequence[str], exemplar: str) -> Dict[str, Any]:
    """Fallback when the LLM is unavailable: criteria/exemplar term overlap + length."""
    words = re.findall(r"[a-z0-9']+", (answer or "").lower())
    answer_terms = set(content_terms(answer))
    met = [c for c in criteria if len(answer_terms & set(content_terms(c))) >= 1]
    exemplar_overlap = len(answer_terms & set(content_terms(exemplar)))
    score = 30
    score += min(30, len(words))
    score += int(30 * (len(met) / max(1, len(criteria))))
    score += min(10, exemplar_overlap * 2)
    score = max(0, min(100, score))
    passed = score >= OPEN_PASS_SCORE and len(words) >= 12
    return {
        "passed": passed,
        "score": score,
        "feedback": (
            "Solid. You covered the main points for this situation."
            if passed
            else "Getting there. Cover more of the checklist with specifics."
        ),
        "tip": "" if passed else "Name the exact fact or step from the lesson you'd use here.",
        "criteria_met": met,
    }


async def grade_open_practice(
    *,
    organization_id: Optional[UUID],
    step: Dict[str, Any],
    answer: str,
    key_point_text: str = "",
) -> Dict[str, Any]:
    """LLM-grade an open_practice answer against its criteria; never raises."""
    criteria = [str(c) for c in step.get("criteria") or [] if str(c).strip()]
    exemplar = str(step.get("exemplar") or "")
    base = {"exemplar": exemplar, "key_point_id": step.get("keyPointId") or ""}
    if looks_like_gibberish(answer) or len(re.findall(r"[a-z0-9']+", answer.lower())) < 5:
        return {
            **base,
            "passed": False,
            "score": 0,
            "feedback": "Write it the way you'd actually say it to the buyer.",
            "tip": "Use a full sentence or two that answers the situation.",
            "criteria_met": [],
        }

    dna = ""
    if organization_id:
        try:
            dna = _clip(build_company_context(organization_id), _DNA_CHARS)
        except Exception as e:
            logger.warning("open practice grade: DNA context failed: %s", e)

    user = "\n".join(
        [
            f"SCENARIO: {step.get('scenario') or ''}",
            f"PROMPT: {step.get('prompt') or ''}",
            f"KEY POINT: {key_point_text or '(see criteria)'}",
            "CRITERIA:",
            *[f"- {c}" for c in criteria],
            f"STRONG EXAMPLE (for calibration, do not require wording): {exemplar}",
            "",
            f"REP ANSWER: {answer}",
            "",
            f"COMPANY_DNA:\n{dna or '(not available)'}",
        ]
    )
    try:
        raw = await openai_chat_json(_OPEN_SYSTEM, user, model="gpt-4o-mini", temperature=0.2)
        score = max(0, min(100, int(raw.get("score") or 0)))
        passed = bool(raw.get("passed")) and score >= OPEN_PASS_SCORE
        return {
            **base,
            "passed": passed,
            "score": score,
            "feedback": str(raw.get("feedback") or "").strip()[:400],
            "tip": "" if passed else str(raw.get("tip") or "").strip()[:300],
            "criteria_met": [str(c) for c in raw.get("criteria_met") or [] if str(c) in criteria],
        }
    except Exception as e:
        logger.warning("open practice LLM grade failed, heuristic fallback: %s", e)
        return {**base, **heuristic_open_grade(answer=answer, criteria=criteria, exemplar=exemplar)}


def grade_step_answer(
    content: Dict[str, Any], *, step_id: str, question_id: Optional[str], answer: Any
) -> Dict[str, Any]:
    """Deterministic grading for guided_practice / check (raises ValueError on bad input)."""
    step = find_step(content, step_id)
    if step is None:
        raise ValueError("Unknown step")
    if step.get("type") not in ("guided_practice", "check"):
        raise ValueError("Step is not auto-graded")
    return {**grade_choice_answer(step, question_id=question_id, answer=answer), "step": step}


def record_attempt(
    db: Session,
    *,
    organization_id: UUID,
    user_id: UUID,
    enrollment_id: UUID,
    block: HatchModuleContentBlock,
    step: Dict[str, Any],
    question_id: Optional[str],
    key_point_id: Optional[str],
    correct: Optional[bool],
    score: Optional[float],
    response: Dict[str, Any],
    feedback: Dict[str, Any],
) -> None:
    db.add(
        HatchLessonStepAttempt(
            organization_id=organization_id,
            user_id=user_id,
            enrollment_id=enrollment_id,
            module_id=block.module_id,
            block_id=block.id,
            lesson_key=(block.lesson_key or (block.content or {}).get("lessonKey") or None),
            step_id=str(step.get("id") or "")[:160],
            step_type=str(step.get("type") or "")[:40],
            question_id=(question_id or None),
            key_point_id=(key_point_id or None),
            correct=correct,
            score=score,
            response=response,
            feedback=feedback,
        )
    )
    db.flush()


def _key_point_index(blocks: Sequence[HatchModuleContentBlock]) -> Dict[str, Dict[str, str]]:
    out: Dict[str, Dict[str, str]] = {}
    for b in blocks:
        content = b.content if isinstance(b.content, dict) else {}
        lesson_title = str(content.get("title") or b.lesson_title or b.title or "")
        for kp in content.get("keyPoints") or []:
            if isinstance(kp, dict) and kp.get("id"):
                out[str(kp["id"])] = {"text": str(kp.get("text") or ""), "lesson": lesson_title}
    return out


def summarize_performance(
    attempts: Sequence[HatchLessonStepAttempt],
    blocks: Sequence[HatchModuleContentBlock],
) -> Dict[str, Any]:
    """First attempt per question → per-key-point accuracy + weak areas."""
    seq_blocks = [b for b in blocks if is_lesson_sequence_block(b.block_type)]
    kp_index = _key_point_index(seq_blocks)
    first: Dict[tuple, HatchLessonStepAttempt] = {}
    for a in sorted(attempts, key=lambda x: x.created_at):
        key = (str(a.block_id), a.step_id, a.question_id or "")
        first.setdefault(key, a)

    per_kp: Dict[str, Dict[str, Any]] = {}
    for a in first.values():
        if a.correct is None or not a.key_point_id:
            continue
        row = per_kp.setdefault(a.key_point_id, {"attempts": 0, "correct": 0})
        row["attempts"] += 1
        row["correct"] += 1 if a.correct else 0

    key_points: List[Dict[str, Any]] = []
    for kp_id, row in per_kp.items():
        meta = kp_index.get(kp_id, {})
        accuracy = row["correct"] / row["attempts"] if row["attempts"] else 0.0
        key_points.append(
            {
                "key_point_id": kp_id,
                "text": meta.get("text", ""),
                "lesson_title": meta.get("lesson", ""),
                "attempts": row["attempts"],
                "correct": row["correct"],
                "accuracy": round(accuracy, 2),
                "weak": accuracy < WEAK_ACCURACY,
            }
        )
    key_points.sort(key=lambda r: (r["accuracy"], r["text"]))
    graded = [a for a in first.values() if a.correct is not None]
    return {
        "lessons_total": len(seq_blocks),
        "questions_answered": len(graded),
        "questions_correct": sum(1 for a in graded if a.correct),
        "key_points": key_points,
        "weak_areas": [kp for kp in key_points if kp["weak"]],
    }
