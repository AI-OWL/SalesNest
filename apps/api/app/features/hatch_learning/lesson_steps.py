"""Grade + record lesson_sequence practice/check answers; per-key-point performance."""

from __future__ import annotations

import copy
import json
import logging
import random
import re
from typing import Any, Dict, List, Optional, Sequence, Tuple
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.hatch_ai.llm import openai_chat_json
from app.features.hatch_courses.context_builder import build_company_context
from app.features.hatch_courses.lesson_sequence import (
    _check_question_issues as check_question_issues,
)
from app.features.hatch_courses.lesson_sequence import (
    content_terms,
    core_knowledge_text,
    find_step,
    grade_choice_answer,
    is_lesson_sequence_block,
    normalize_step,
    practice_alignment_issues,
    step_issues,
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


_VARIANT_SYSTEM = """You write ONE fresh practice item that re-tests an idea a sales rep just got wrong.

Rules:
- Test the SAME key point from a different angle: a new buyer, a new situation, new wording.
  Never reuse sentences, option text, or the correct answer wording from ORIGINAL.
- Use only facts from LESSON TEACHING. Do not invent products, numbers, or policies.
- Wrong options must be plausible mistakes a real rep would make.
- Speak to the rep in second person. No em dashes.

Return STRICT JSON in exactly the SHAPE given."""

_VARIANT_SHAPES = {
    "guided_practice": (
        '{"scenario": str, "prompt": str, "hint": str, "explanation": str, '
        '"choices": [{"text": str, "correct": bool, "feedback": str}] (3-4 items, exactly one correct)}'
    ),
    "open_practice": (
        '{"scenario": str, "prompt": str, "criteria": [str] (2-4 observable criteria), '
        '"exemplar": str (a full model answer, 25+ words)}'
    ),
    "mcq": '{"kind": "mcq", "prompt": str, "options": [str] (4 items), "correctIndex": int, "explanation": str}',
    "true_false": '{"kind": "true_false", "prompt": str (a statement), "correct": bool, "explanation": str}',
    "ranking": (
        '{"kind": "ranking", "prompt": str, "items": [str] (3-5 steps in the CORRECT order), '
        '"explanation": str}'
    ),
}


def _shuffle_item(item: Dict[str, Any], rng: random.Random) -> Dict[str, Any]:
    """Re-order answer options so position can't be memorized (mcq keeps correctIndex in sync)."""
    out = copy.deepcopy(item)
    if isinstance(out.get("choices"), list):
        rng.shuffle(out["choices"])
    if out.get("kind") == "mcq" and isinstance(out.get("options"), list):
        options = out["options"]
        idx = out.get("correctIndex")
        if isinstance(idx, int) and 0 <= idx < len(options):
            answer = options[idx]
            rng.shuffle(options)
            out["correctIndex"] = options.index(answer)
    return out


def _lesson_teaching(content: Dict[str, Any]) -> str:
    core = next(
        (
            s
            for s in content.get("steps") or []
            if isinstance(s, dict) and s.get("type") == "core_knowledge"
        ),
        None,
    )
    return core_knowledge_text(core) if core else ""


def _variant_target(
    content: Dict[str, Any], step: Dict[str, Any], question_id: Optional[str]
) -> Tuple[str, Dict[str, Any]]:
    """(shape key, original item) for the step or one check question; raises ValueError."""
    step_type = str(step.get("type") or "")
    if step_type in ("guided_practice", "open_practice"):
        return step_type, step
    if step_type == "check":
        q = next(
            (
                q
                for q in step.get("questions") or []
                if isinstance(q, dict) and q.get("id") == question_id
            ),
            None,
        )
        if q is None:
            raise ValueError("Unknown question")
        return str(q.get("kind") or "mcq"), q
    raise ValueError("This step has no practice to retry")


def _normalize_variant(
    shape: str, raw: Dict[str, Any], original: Dict[str, Any], *, variant_id: str, teaching: str
) -> Optional[Dict[str, Any]]:
    """Coerce + validate an LLM variant; None when it's unusable."""
    kp = str(original.get("keyPointId") or "")
    kp_ids = [kp] if kp else []
    if shape in ("guided_practice", "open_practice"):
        item = normalize_step(
            shape, {**raw, "keyPointId": kp}, lesson_key=variant_id, key_point_ids_=kp_ids
        )
        item["format"] = original.get("format") or item.get("format")
        issues = step_issues(shape, item) + practice_alignment_issues(shape, item, teaching)
        # normalize_step derives ids from lesson_key; keep them unique per variant.
        item["id"] = variant_id
        for i, c in enumerate(item.get("choices") or []):
            c["id"] = f"{variant_id}-c{i + 1}"
    else:
        wrapped = normalize_step(
            "check",
            {"questions": [{**raw, "kind": shape, "keyPointId": kp}]},
            lesson_key=variant_id,
            key_point_ids_=kp_ids,
        )
        questions = wrapped.get("questions") or []
        if not questions:
            return None
        item = {**questions[0], "id": variant_id}
        issues = check_question_issues(item) + practice_alignment_issues(
            "check", {"questions": [item]}, teaching
        )
    if issues:
        logger.info("lesson variant rejected (%s): %s", shape, "; ".join(issues)[:300])
        return None
    return item


async def build_practice_variant(
    *,
    content: Dict[str, Any],
    step: Dict[str, Any],
    question_id: Optional[str],
    attempt: int,
) -> Dict[str, Any]:
    """A new item on the same key point after a miss. Falls back to a reshuffled original.

    Returns ``{"item": dict, "fresh": bool}``; raises ValueError for non-practice targets.
    """
    shape, original = _variant_target(content, step, question_id)
    variant_id = f"{original.get('id')}-v{max(1, attempt)}"
    rng = random.Random()
    teaching = _lesson_teaching(content)
    kp_text = next(
        (
            str(kp.get("text") or "")
            for kp in content.get("keyPoints") or []
            if isinstance(kp, dict) and kp.get("id") == original.get("keyPointId")
        ),
        "",
    )
    original_view = {
        k: v
        for k, v in original.items()
        if k not in ("id", "keyPointId") and not str(k).startswith("_")
    }
    user = "\n".join(
        [
            f"KEY POINT: {kp_text or '(infer from ORIGINAL)'}",
            f"ORIGINAL (the rep got this wrong): {json.dumps(original_view, ensure_ascii=False)[:3000]}",
            f"SHAPE: {_VARIANT_SHAPES[shape]}",
            "",
            f"LESSON TEACHING:\n{_clip(teaching, 4000) or '(not available)'}",
        ]
    )
    try:
        raw = await openai_chat_json(
            _VARIANT_SYSTEM, user, model="gpt-4o-mini", temperature=0.8, timeout=40.0
        )
        item = _normalize_variant(shape, raw, original, variant_id=variant_id, teaching=teaching)
        if item is not None:
            return {"item": _shuffle_item(item, rng), "fresh": True}
    except Exception as e:
        logger.warning("lesson variant LLM failed, reshuffling original: %s", e)
    fallback = {**copy.deepcopy(original), "id": variant_id}
    for i, c in enumerate(fallback.get("choices") or []):
        c["id"] = f"{variant_id}-c{i + 1}"
    return {"item": _shuffle_item(fallback, rng), "fresh": False}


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
