"""Deterministic graders for non-LLM question formats."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Mapping, Optional, Sequence


@dataclass(frozen=True)
class GradeResult:
    correct: bool
    score: float
    explanation: Optional[str] = None
    feedback: Optional[str] = None
    missing_points: list[str] = field(default_factory=list)
    needs_llm: bool = False


_LLM_FORMATS = frozenset({"short_text", "scenario_open", "explain_in_own_words"})


def _norm_text(value: Any) -> str:
    s = str(value or "").strip().lower()
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"[^\w\s]", "", s)
    return s


def _as_list(value: Any) -> list[Any]:
    if value is None:
        return []
    if isinstance(value, list):
        return value
    return [value]


def grade_answer(
    *,
    format_name: str,
    payload: Mapping[str, Any],
    user_answer: Any,
    explanation: Optional[str] = None,
) -> GradeResult:
    """Grade a learner answer. LLM formats return needs_llm=True unless deterministic pre-check hits."""
    if format_name in _LLM_FORMATS:
        pre = _grade_short_text_precheck(payload, user_answer, explanation)
        if pre is not None:
            return pre
        return GradeResult(correct=False, score=0.0, needs_llm=True, explanation=explanation)

    graders = {
        "mcq_single": _grade_mcq_single,
        "mcq_multi": _grade_mcq_multi,
        "true_false": _grade_true_false,
        "match_pairs": _grade_match_pairs,
        "fill_blank": _grade_fill_blank,
        "word_bank": _grade_word_bank,
        "order_steps": _grade_order_steps,
        "scenario_choice": _grade_mcq_single,
        "spot_the_mistake": _grade_spot_the_mistake,
    }
    fn = graders.get(format_name)
    if fn is None:
        return GradeResult(correct=False, score=0.0, feedback=f"Unknown format: {format_name}")
    result = fn(payload, user_answer)
    if result.explanation is None and explanation:
        return GradeResult(
            correct=result.correct,
            score=result.score,
            explanation=explanation,
            feedback=result.feedback,
            missing_points=list(result.missing_points),
            needs_llm=result.needs_llm,
        )
    return result


def _grade_mcq_single(payload: Mapping[str, Any], user_answer: Any) -> GradeResult:
    answer_index = payload.get("answer_index")
    if answer_index is None and "answer" in payload:
        # allow letter keys
        answer_index = payload.get("answer")
    try:
        chosen = (
            int(user_answer.get("index")) if isinstance(user_answer, dict) else int(user_answer)
        )
        expected = int(answer_index)
    except (TypeError, ValueError):
        return GradeResult(correct=False, score=0.0, feedback="Pick one option.")
    ok = chosen == expected
    return GradeResult(correct=ok, score=1.0 if ok else 0.0)


def _grade_mcq_multi(payload: Mapping[str, Any], user_answer: Any) -> GradeResult:
    expected = set(
        int(x) for x in _as_list(payload.get("answer_indices") or payload.get("answers"))
    )
    if isinstance(user_answer, dict):
        raw = user_answer.get("indices") or user_answer.get("answers") or []
    else:
        raw = _as_list(user_answer)
    try:
        chosen = set(int(x) for x in raw)
    except (TypeError, ValueError):
        return GradeResult(correct=False, score=0.0)
    if not expected:
        return GradeResult(correct=False, score=0.0, feedback="Question misconfigured.")
    overlap = len(expected & chosen)
    score = overlap / max(len(expected | chosen), 1)
    # Require exact set for "correct"
    ok = chosen == expected
    return GradeResult(correct=ok, score=1.0 if ok else float(score))


def _grade_true_false(payload: Mapping[str, Any], user_answer: Any) -> GradeResult:
    expected = payload.get("answer")
    if isinstance(user_answer, dict):
        raw = user_answer.get("value", user_answer.get("answer"))
    else:
        raw = user_answer
    if isinstance(raw, str):
        raw_norm = raw.strip().lower()
        chosen = raw_norm in ("true", "t", "yes", "1")
        if raw_norm in ("false", "f", "no", "0"):
            chosen = False
        elif raw_norm not in ("true", "t", "yes", "1", "false", "f", "no", "0"):
            return GradeResult(correct=False, score=0.0)
    else:
        chosen = bool(raw)
    ok = bool(expected) is bool(chosen)
    return GradeResult(correct=ok, score=1.0 if ok else 0.0)


def _grade_match_pairs(payload: Mapping[str, Any], user_answer: Any) -> GradeResult:
    # payload.pairs = [{"left": "...", "right": "..."}, ...]
    # user_answer = {"matches": {"left_id_or_text": "right", ...}} or list of [left, right]
    pairs = payload.get("pairs") or []
    expected: dict[str, str] = {}
    for p in pairs:
        if isinstance(p, dict):
            expected[_norm_text(p.get("left"))] = _norm_text(p.get("right"))
    matches: dict[str, str] = {}
    if isinstance(user_answer, dict):
        raw = user_answer.get("matches") or user_answer
        if isinstance(raw, dict):
            matches = {_norm_text(k): _norm_text(v) for k, v in raw.items() if k != "matches"}
    elif isinstance(user_answer, list):
        for row in user_answer:
            if isinstance(row, (list, tuple)) and len(row) >= 2:
                matches[_norm_text(row[0])] = _norm_text(row[1])
    if not expected:
        return GradeResult(correct=False, score=0.0)
    correct_n = sum(1 for k, v in expected.items() if matches.get(k) == v)
    score = correct_n / len(expected)
    return GradeResult(correct=score >= 1.0, score=float(score))


def _grade_fill_blank(payload: Mapping[str, Any], user_answer: Any) -> GradeResult:
    accept: list[str] = []
    for key in ("accept", "answers", "blanks"):
        for item in _as_list(payload.get(key)):
            accept.append(_norm_text(item))
    accept = [a for a in accept if a]
    if isinstance(user_answer, dict):
        texts = _as_list(
            user_answer.get("text") or user_answer.get("blanks") or user_answer.get("answers")
        )
    else:
        texts = _as_list(user_answer)
    norms = [_norm_text(t) for t in texts]
    if not accept:
        return GradeResult(correct=False, score=0.0)
    # Single blank: any accept match
    if len(norms) <= 1:
        ok = bool(norms) and norms[0] in accept
        return GradeResult(correct=ok, score=1.0 if ok else 0.0)
    # Multi blank: zip against blanks list
    blanks = [_norm_text(b) for b in _as_list(payload.get("blanks"))]
    if blanks and len(blanks) == len(norms):
        hits = sum(1 for a, b in zip(norms, blanks) if a == b or a in accept)
        score = hits / len(blanks)
        return GradeResult(correct=score >= 1.0, score=float(score))
    ok = all(n in accept for n in norms)
    return GradeResult(correct=ok, score=1.0 if ok else 0.0)


def _grade_word_bank(payload: Mapping[str, Any], user_answer: Any) -> GradeResult:
    # Same as ordered list of accepted tokens
    expected = [_norm_text(x) for x in _as_list(payload.get("answer") or payload.get("order"))]
    if isinstance(user_answer, dict):
        chosen = [
            _norm_text(x) for x in _as_list(user_answer.get("order") or user_answer.get("words"))
        ]
    else:
        chosen = [_norm_text(x) for x in _as_list(user_answer)]
    if not expected:
        return GradeResult(correct=False, score=0.0)
    ok = chosen == expected
    # Partial: bag overlap if order-insensitive flag
    if payload.get("order_insensitive"):
        ok = sorted(chosen) == sorted(expected)
    score = 1.0 if ok else (len([w for w in chosen if w in expected]) / max(len(expected), 1) * 0.5)
    return GradeResult(correct=ok, score=float(score))


def _grade_order_steps(payload: Mapping[str, Any], user_answer: Any) -> GradeResult:
    expected = [_norm_text(x) for x in _as_list(payload.get("order") or payload.get("answer"))]
    if isinstance(user_answer, dict):
        chosen = [
            _norm_text(x) for x in _as_list(user_answer.get("order") or user_answer.get("steps"))
        ]
    else:
        chosen = [_norm_text(x) for x in _as_list(user_answer)]
    # Also allow index order
    if chosen and all(c.isdigit() for c in chosen):
        try:
            idx = [int(c) for c in chosen]
            ok = idx == list(range(len(expected))) or idx == [
                int(x) for x in _as_list(payload.get("answer_indices") or [])
            ]
            if _as_list(payload.get("answer_indices")):
                expected_idx = [int(x) for x in payload.get("answer_indices")]
                ok = idx == expected_idx
                return GradeResult(correct=ok, score=1.0 if ok else 0.0)
        except ValueError:
            pass
    ok = chosen == expected
    if not ok and expected:
        # Kendall-ish partial: fraction of adjacent pairs in correct order
        pos = {v: i for i, v in enumerate(expected)}
        filtered = [c for c in chosen if c in pos]
        if len(filtered) >= 2:
            good = 0
            total = 0
            for i in range(len(filtered) - 1):
                total += 1
                if pos[filtered[i]] < pos[filtered[i + 1]]:
                    good += 1
            score = good / total
        else:
            score = 0.0
        return GradeResult(correct=False, score=float(score))
    return GradeResult(correct=ok, score=1.0 if ok else 0.0)


def _grade_spot_the_mistake(payload: Mapping[str, Any], user_answer: Any) -> GradeResult:
    # Prefer index; also accept token match
    if "answer_index" in payload:
        return _grade_mcq_single(payload, user_answer)
    expected = _norm_text(payload.get("answer") or payload.get("mistake"))
    if isinstance(user_answer, dict):
        chosen = _norm_text(
            user_answer.get("text") or user_answer.get("mistake") or user_answer.get("answer")
        )
    else:
        chosen = _norm_text(user_answer)
    ok = bool(expected) and chosen == expected
    return GradeResult(correct=ok, score=1.0 if ok else 0.0)


def _grade_short_text_precheck(
    payload: Mapping[str, Any],
    user_answer: Any,
    explanation: Optional[str],
) -> Optional[GradeResult]:
    """Exact / accept-list match before spending LLM tokens."""
    accept = [_norm_text(x) for x in _as_list(payload.get("accept") or payload.get("answer_key"))]
    key = payload.get("answer_key") or payload.get("answer")
    if isinstance(key, str):
        accept.append(_norm_text(key))
    accept = [a for a in accept if a]
    if isinstance(user_answer, dict):
        text = _norm_text(user_answer.get("text") or user_answer.get("answer"))
    else:
        text = _norm_text(user_answer)
    if text and text in accept:
        return GradeResult(
            correct=True,
            score=1.0,
            explanation=explanation,
            feedback="Nice — that matches the key.",
        )
    # Fuzzy: high token overlap with primary key
    if text and accept:
        key_tokens = set(accept[0].split())
        ans_tokens = set(text.split())
        if key_tokens and len(key_tokens & ans_tokens) / len(key_tokens) >= 0.9:
            return GradeResult(correct=True, score=1.0, explanation=explanation)
    return None


def public_payload(format_name: str, payload: Mapping[str, Any]) -> dict[str, Any]:
    """Strip answer keys before sending to the client."""
    data = dict(payload or {})
    for key in (
        "answer",
        "answer_index",
        "answer_indices",
        "answers",
        "accept",
        "answer_key",
        "rubric",
        "order",
        "mistake",
        "blanks",
    ):
        data.pop(key, None)
    # match_pairs: keep left prompts only
    if format_name == "match_pairs" and "pairs" in data:
        pairs = data.get("pairs") or []
        data["left"] = [p.get("left") for p in pairs if isinstance(p, dict)]
        data["right_options"] = [p.get("right") for p in pairs if isinstance(p, dict)]
        # shuffle rights is FE responsibility; do not include pairing
        data.pop("pairs", None)
    # hints may stay
    return data
