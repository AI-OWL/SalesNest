"""Grade So What drill answers against Company Information (value props, ICP, pains)."""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.features.hatch_ai.llm import openai_chat_json
from app.features.hatch_courses.context_builder import build_company_context
from app.prompts.coach.coach_voice import COACH_PERSONA, COACH_TEACHER_MOVES, COACH_VOICE_RULES

logger = logging.getLogger(__name__)

_LEVEL_LABELS = ("SURFACE", "DEEPER", "CORE")

_SYSTEM_FEATURE = f"""You validate the FEATURE a sales rep typed to start a "So What?" drill.

{COACH_PERSONA.strip()}

Fail if the text is gibberish, keyboard mash, nonsense syllables, placeholder junk, or not a plausible product/capability from COMPANY_DNA.
Pass only if it names a real-sounding feature, capability, or offer that fits this company (even if paraphrased).

Tone: friendly coach chatting with a teammate. Short. Second person (you/your).
Never say "not found", "404", "vague", "lacks clarity", or sound like a rubric.

Good fail feedback: "Name a real feature from your company, something buyers would recognize."
Good tip: "e.g. interactive roleplay or call coaching."

Return STRICT JSON:
{{
  "passed": bool,
  "score": int 0-100,
  "feedback": "1 short friendly sentence",
  "tip": "short rewrite hint if failed, else empty string",
  "dna_alignment": "which DNA product/capability it maps to, or 'gibberish' / 'off-DNA'",
  "model_answer": "if failed: one strong example feature line from COMPANY_DNA; else empty",
  "why": "if failed: one sentence why that example works; else empty"
}}
"""

_SYSTEM = f"""You coach a sales rep through a "So What?" drill using the company's real DNA.

{COACH_PERSONA.strip()}

{COACH_TEACHER_MOVES.strip()}

{COACH_VOICE_RULES.strip()}

The rep named a product feature, then answers progressive "so what?" prompts:
- Level 1 SURFACE: what buyers/reps gain or avoid day to day
- Level 2 DEEPER: what they can do now / what breaks without it
- Level 3 CORE: the outcome they'd pay for (ICP pain / value prop)

Score 0-100 and decide pass/fail for THIS level only.
Pass ONLY if ALL are true:
1) concrete buyer outcome (not feature restatement)
2) grounded in COMPANY_DNA (ICP, pain, value prop, or product language)
3) score would be 75+
Fail gibberish, keyboard mash, generic fluff ("helps them improve", "saves time"),
feature restatements, or answers that ignore Company Information.
When in doubt, FAIL and coach a tighter rewrite.

Tone rules (critical):
- Sound like Hatch Coach teaching beside them, not a rubric grading a paper.
- Use "you" / "your". Keep feedback under ~20 words.
- Tip under ~25 words: one concrete rewrite idea.
- Never use em dashes (—) or hyphen punctuation; use periods or commas.
- NEVER write essay-style critique like "The answer is vague…", "lacks clarity",
  "does not connect", "relevance to the … context", "operational benefit".
- Prefer: "Almost. Make it clearer what reps gain day to day."

Good fail example:
  feedback: "Almost. Spell out what reps gain from this in real calls."
  tip: "Say how roleplay builds confidence before they talk to buyers."
  model_answer: "Reps rehearse pricing objections in Hatch roleplay so they walk into live calls calm and ready."
  why: "It names a daily buyer/rep win tied to your product, not a vague 'helps them improve'."

On EVERY fail you MUST fill model_answer + why so the learner can see a winning line and the reason.
model_answer must be grounded in COMPANY_DNA (product, ICP pain, or value prop). Never leave them empty on fail.

Return STRICT JSON:
{{
  "passed": bool,
  "score": int 0-100,
  "feedback": "1 short friendly coaching sentence",
  "tip": "one concrete rewrite hint if failed, else empty string",
  "dna_alignment": "short phrase on which DNA angle it hits (or misses)",
  "model_answer": "if failed: one strong sample answer for THIS level (1 sentence); else empty",
  "why": "if failed: one sentence explaining why that sample works; else empty"
}}
"""

_STIFF_FEEDBACK_RE = re.compile(
    r"\b("
    r"the answer is|lacks clarity|does not connect|doesn't connect|"
    r"operational benefit|relevance to|training effectiveness context|"
    r"concrete operational|insufficient|inadequate|fails to"
    r")\b",
    re.I,
)

_FRIENDLY_FAIL_BY_LEVEL = (
    "Almost. Make it clearer what people gain or avoid day to day.",
    "Go one step further. What can they do now that they couldn't before?",
    "Name the outcome they'd actually pay for.",
)

_MODEL_ANSWER_BY_LEVEL = (
    "Buyers cut wasted live-call mistakes because reps rehearse tough objections in practice first.",
    "Without this, managers keep burning pipeline on unready reps. With it, they only put ready voices on live deals.",
    "They pay to protect revenue: faster ramp and fewer blown discovery calls against their ICP.",
)

_WHY_BY_LEVEL = (
    "It names a concrete day-to-day gain tied to the feature, not generic 'improvement'.",
    "It contrasts life with vs without the capability, which is the DEEPER so-what move.",
    "It lands on the paycheck outcome a buyer would fund, grounded in ICP pain.",
)


def looks_like_gibberish(text: str) -> bool:
    """Catch keyboard mash / nonsense tokens before (or without) LLM."""
    t = (text or "").strip().lower()
    if not t:
        return True
    words = re.findall(r"[a-z0-9']+", t)
    if not words:
        return True
    junk = {"asdf", "qwerty", "test", "lol", "ok", "abc", "blah", "foo", "bar", "xxx", "zzz", "idk"}
    if all(w in junk or len(w) <= 2 for w in words):
        return True

    suspicious = 0
    for w in words:
        if len(w) < 4:
            continue
        vowels = len(re.findall(r"[aeiou]", w))
        v_ratio = vowels / len(w)
        if v_ratio < 0.22:
            suspicious += 1
        if re.search(r"[bcdfghjklmnpqrstvwxyz]{4,}", w):
            suspicious += 1
        if re.search(r"(.)\1{3,}", w):
            suspicious += 1
        # uncommon letter pairs often in mash
        if re.search(r"(xq|qx|zx|xz|qj|jq|vx|jx|kx|zq|wz|vb){1,}", w) and v_ratio < 0.35:
            suspicious += 1
    # majority of long tokens look mashed
    long_words = [w for w in words if len(w) >= 5]
    if long_words and suspicious >= max(1, len(long_words)):
        return True
    if len(long_words) >= 2 and suspicious >= 2:
        return True
    return False


_PASS_SCORE_FLOOR = 75

_GENERIC_FLUFF = re.compile(
    r"\b("
    r"helps? (them|buyers?|customers?|reps?) (improve|succeed|grow)|"
    r"saves? time|better (results?|outcomes?)|more efficient|"
    r"increases? (productivity|performance)|makes? (it|things) easier|"
    r"good for (the )?business|adds? value"
    r")\b",
    re.I,
)


def _heuristic_grade(
    *,
    feature: str,
    answer: str,
    level: int,
    dna_snippet: str,
) -> Dict[str, Any]:
    """Fallback when LLM is unavailable — lightweight DNA keyword + structure checks."""
    text = answer.strip().lower()
    words = re.findall(r"[a-z0-9']+", text)
    score = 35
    reasons: List[str] = []

    if len(words) >= 10:
        score += 15
    elif len(words) >= 6:
        score += 8
    else:
        reasons.append("Add a fuller buyer-outcome sentence.")

    feature_tokens = set(re.findall(r"[a-z0-9']+", feature.lower()))
    overlap = sum(1 for w in words if w in feature_tokens and len(w) > 3)
    if overlap >= max(2, len(words) // 2):
        score -= 20
        reasons.append("Don't just restate the feature. Push to buyer value.")

    if _GENERIC_FLUFF.search(text):
        score -= 20
        reasons.append("Too generic. Name a concrete gain tied to your Company Information.")

    buyer_cues = (
        "buyer",
        "customer",
        "prospect",
        "team",
        "manager",
        "rep",
        "they",
        "their",
        "save",
        "faster",
        "revenue",
        "risk",
        "deal",
        "pipeline",
        "close",
        "pain",
        "time",
        "cost",
    )
    if any(c in text for c in buyer_cues):
        score += 12
    else:
        reasons.append("Center the answer on what the buyer gains or avoids.")

    dna_lower = (dna_snippet or "").lower()
    dna_hits = 0
    # Prefer distinctive DNA tokens (skip ultra-common English).
    stop = {
        "about",
        "after",
        "their",
        "there",
        "these",
        "those",
        "which",
        "where",
        "while",
        "would",
        "could",
        "should",
        "company",
        "product",
        "sales",
        "training",
        "customer",
        "customers",
        "business",
        "platform",
    }
    for token in re.findall(r"[a-z]{5,}", dna_lower):
        if token in stop:
            continue
        if token in text:
            dna_hits += 1
            if dna_hits >= 2:
                break
    if dna_hits:
        score += 20
    elif dna_snippet.strip():
        score -= 15
        reasons.append("Tie it to your company's real ICP, pains, or value props.")

    if level >= 1 and not any(
        x in text
        for x in (
            "without",
            "if they",
            "can't",
            "cannot",
            "able to",
            "now they",
            "because",
            "so they",
            "lets them",
            "let them",
        )
    ):
        score -= 8
        reasons.append("Go deeper. What becomes possible (or painful) without it?")

    score = max(0, min(100, score))
    # With DNA present, require at least one DNA keyword hit to pass.
    dna_ok = (not dna_snippet.strip()) or dna_hits >= 1
    passed = score >= _PASS_SCORE_FLOOR and dna_ok
    if not dna_ok and not reasons:
        reasons.append("Tie it to your company's real ICP, pains, or value props.")
    feedback = (
        "Nice. That lands as a real buyer outcome."
        if passed
        else (reasons[0] if reasons else _FRIENDLY_FAIL_BY_LEVEL[max(0, min(2, level))])
    )
    tip = (
        ""
        if passed
        else (
            reasons[1]
            if len(reasons) > 1
            else "Rewrite with a specific buyer win from your company."
        )
    )
    lvl = max(0, min(2, level))
    return {
        "passed": passed,
        "score": score,
        "feedback": feedback,
        "tip": tip,
        "dna_alignment": "heuristic check vs Company Information keywords",
        "model_answer": "" if passed else _MODEL_ANSWER_BY_LEVEL[lvl],
        "why": "" if passed else _WHY_BY_LEVEL[lvl],
    }


def _soften_coach_copy(
    *,
    feedback: str,
    tip: str,
    passed: bool,
    level: int,
    default_fail_feedback: str,
) -> tuple[str, str]:
    """Replace stiff / rubric-like LLM copy with short friendly coaching."""
    fb = (feedback or "").strip()
    tp = (tip or "").strip()
    if passed:
        return fb, ""

    stiff = bool(_STIFF_FEEDBACK_RE.search(fb)) or len(fb) > 140
    if stiff or not fb:
        fb = default_fail_feedback or _FRIENDLY_FAIL_BY_LEVEL[max(0, min(2, level))]

    # Tip: keep short and actionable.
    tp = re.sub(r"^(tip:\s*)", "", tp, flags=re.I).strip()
    if tp and _STIFF_FEEDBACK_RE.search(tp):
        tp = "Say what they gain, avoid, or can do because of this."
    elif len(tp) > 110:
        cut = tp[:107].rsplit(" ", 1)[0].rstrip(",;:")
        tp = (
            (cut + "…")
            if len(cut) >= 24
            else "Say what they gain, avoid, or can do because of this."
        )
    return fb, tp


def _normalize_result(
    raw: Dict[str, Any],
    *,
    default_pass_feedback: str,
    default_fail_feedback: str,
    level: int = 0,
) -> Dict[str, Any]:
    try:
        score = int(raw.get("score", 0))
    except (TypeError, ValueError):
        score = 0
    score = max(0, min(100, score))
    model_passed = bool(raw.get("passed")) if "passed" in raw else score >= _PASS_SCORE_FLOOR
    # Hard floor: never advance on soft model passes or low scores.
    passed = bool(model_passed) and score >= _PASS_SCORE_FLOOR
    feedback = str(raw.get("feedback") or "").strip() or (
        default_pass_feedback if passed else default_fail_feedback
    )
    if model_passed and not passed and not feedback:
        feedback = default_fail_feedback
    tip = str(raw.get("tip") or "").strip()
    feedback, tip = _soften_coach_copy(
        feedback=feedback,
        tip=tip,
        passed=passed,
        level=level,
        default_fail_feedback=default_fail_feedback,
    )

    # No dashes used as punctuation in learner-facing copy.
    from app.lib.human_copy import strip_dash_punctuation

    feedback = strip_dash_punctuation(feedback)
    tip = strip_dash_punctuation(tip)
    dna_alignment = str(raw.get("dna_alignment") or "").strip()
    model_answer = str(raw.get("model_answer") or "").strip()
    why = str(raw.get("why") or "").strip()
    if not passed:
        lvl = max(0, min(2, level))
        if not model_answer:
            model_answer = _MODEL_ANSWER_BY_LEVEL[lvl]
        if not why:
            why = _WHY_BY_LEVEL[lvl]
        model_answer = strip_dash_punctuation(model_answer)
        why = strip_dash_punctuation(why)
    else:
        model_answer = ""
        why = ""
    return {
        "passed": passed,
        "score": score,
        "feedback": feedback[:220],
        "tip": tip[:160] if not passed else "",
        "dna_alignment": dna_alignment[:160],
        "model_answer": model_answer[:280] if not passed else "",
        "why": why[:220] if not passed else "",
    }


def _fail_payload(
    *,
    score: int,
    feedback: str,
    tip: str,
    dna_alignment: str,
    model_answer: str,
    why: str,
) -> Dict[str, Any]:
    return {
        "passed": False,
        "score": score,
        "feedback": feedback,
        "tip": tip,
        "dna_alignment": dna_alignment,
        "model_answer": model_answer,
        "why": why,
    }


def _heuristic_feature(feature: str, dna_snippet: str) -> Dict[str, Any]:
    example = "AI voice roleplay for objection practice"
    why = "It names a real capability buyers would recognize from how you sell."
    if looks_like_gibberish(feature):
        return _fail_payload(
            score=5,
            feedback="Write a real feature from your company, not random characters.",
            tip="Name a capability you actually sell (e.g. voice practice, call scoring, analytics).",
            dna_alignment="gibberish",
            model_answer=example,
            why=why,
        )
    words = re.findall(r"[a-z0-9']+", feature.lower())
    dna_lower = (dna_snippet or "").lower()
    hits = sum(1 for w in words if len(w) >= 4 and w in dna_lower)
    if dna_snippet.strip() and hits == 0:
        return _fail_payload(
            score=35,
            feedback="Try writing a feature that matches how your company describes the product.",
            tip="Use language from your product description, ICP, or value props.",
            dna_alignment="off-DNA",
            model_answer=example,
            why="Strong features echo your Company Information wording, not generic software words.",
        )
    return {
        "passed": True,
        "score": 70 if hits else 62,
        "feedback": "Got it. We’ll push this feature through the So What ladder.",
        "tip": "",
        "dna_alignment": "feature accepted",
        "model_answer": "",
        "why": "",
    }


async def grade_so_what_feature(
    *,
    organization_id: Optional[UUID],
    feature: str,
) -> Dict[str, Any]:
    feature = (feature or "").strip()
    if len(feature) < 4:
        return _fail_payload(
            score=0,
            feedback="Name a real product feature first.",
            tip="Use at least a short phrase (e.g. “AI call coaching”).",
            dna_alignment="too short",
            model_answer="AI call coaching",
            why="A short, concrete capability beats a one-word stub.",
        )
    if looks_like_gibberish(feature):
        return _fail_payload(
            score=5,
            feedback="Write a real feature from your company, not random characters.",
            tip="Type a product capability in plain English (what you sell).",
            dna_alignment="gibberish",
            model_answer="AI voice roleplay for objection practice",
            why="It names a real capability buyers would recognize from how you sell.",
        )

    dna_context = ""
    if organization_id is not None:
        try:
            dna_context = build_company_context(organization_id)[:6000]
        except Exception:
            logger.exception("so_what_grade: feature DNA context failed org=%s", organization_id)

    if not dna_context.strip():
        return _heuristic_feature(feature, "")

    user_blob = f"""COMPANY_DNA:
{dna_context}

FEATURE_TYPED: {feature}
"""
    try:
        raw = await openai_chat_json(_SYSTEM_FEATURE, user_blob, temperature=0.1, timeout=35.0)
        result = _normalize_result(
            raw,
            default_pass_feedback="Nice. That sounds like a real feature. Let’s go deeper.",
            default_fail_feedback="Try a real feature from your company, something buyers would recognize.",
            level=0,
        )
        # Never accept gibberish even if the model is soft.
        if looks_like_gibberish(feature):
            result["passed"] = False
            result["score"] = min(result["score"], 10)
            result["feedback"] = "Write a real feature from your company, not random characters."
            result["tip"] = "Type a product capability in plain English (what you sell)."
            result["dna_alignment"] = "gibberish"
        return result
    except Exception:
        logger.exception("so_what_grade: feature LLM failed; using heuristic")
        return _heuristic_feature(feature, dna_context[:1500])


async def grade_so_what_answer(
    *,
    organization_id: Optional[UUID],
    feature: str,
    level: int,
    prompt: str,
    answer: str,
    previous_answers: Optional[List[str]] = None,
    phase: str = "ladder",
) -> Dict[str, Any]:
    phase_norm = (phase or "ladder").strip().lower()
    if phase_norm == "feature":
        return await grade_so_what_feature(organization_id=organization_id, feature=feature)

    level = max(0, min(2, int(level)))
    feature = (feature or "").strip()
    answer = (answer or "").strip()
    prompt = (prompt or "").strip()
    previous_answers = [str(a).strip() for a in (previous_answers or []) if str(a).strip()]

    dna_context = ""
    if organization_id is not None:
        try:
            dna_context = build_company_context(organization_id)[:6000]
        except Exception:
            logger.exception(
                "so_what_grade: failed to build company context org=%s", organization_id
            )

    if looks_like_gibberish(answer):
        return _fail_payload(
            score=5,
            feedback="Write this according to your company: a clear buyer outcome, not random text.",
            tip="Say what the buyer can do, save, or avoid with your product.",
            dna_alignment="gibberish",
            model_answer=_MODEL_ANSWER_BY_LEVEL[level],
            why=_WHY_BY_LEVEL[level],
        )

    if not answer or len(answer) < 8:
        return _fail_payload(
            score=0,
            feedback="Give a real sentence about the buyer outcome.",
            tip="Start with what the buyer can do, save, or avoid.",
            dna_alignment="too short",
            model_answer=_MODEL_ANSWER_BY_LEVEL[level],
            why=_WHY_BY_LEVEL[level],
        )

    if not dna_context.strip():
        # No DNA yet — still grade for buyer-centered depth so the drill isn't a free pass.
        result = _heuristic_grade(feature=feature, answer=answer, level=level, dna_snippet="")
        result["feedback"] = (
            result["feedback"]
            + " (Company Information is thin, so focus on clear buyer outcomes until DNA is filled in.)"
        )
        return result

    user_blob = f"""COMPANY_DNA:
{dna_context}

FEATURE: {feature}
LEVEL: {level + 1}/3 ({_LEVEL_LABELS[level]})
PROMPT: {prompt}
PREVIOUS_ANSWERS: {previous_answers or "(none)"}
LEARNER_ANSWER: {answer}
"""

    try:
        raw = await openai_chat_json(_SYSTEM, user_blob, temperature=0.15, timeout=45.0)
    except Exception:
        logger.exception("so_what_grade: LLM failed; using heuristic")
        return _heuristic_grade(
            feature=feature, answer=answer, level=level, dna_snippet=dna_context[:1500]
        )

    result = _normalize_result(
        raw,
        default_pass_feedback="Nice. That connects to how your buyers buy.",
        default_fail_feedback=_FRIENDLY_FAIL_BY_LEVEL[level],
        level=level,
    )
    # Safety nets the model sometimes misses.
    if looks_like_gibberish(answer):
        result["passed"] = False
        result["score"] = min(int(result["score"]), 10)
        result["feedback"] = "Write a clear buyer outcome, not random text."
        result["tip"] = "Say what the buyer can do, save, or avoid with your product."
        result["dna_alignment"] = "gibberish"
        result["model_answer"] = result.get("model_answer") or _MODEL_ANSWER_BY_LEVEL[level]
        result["why"] = result.get("why") or _WHY_BY_LEVEL[level]
        return result
    if _GENERIC_FLUFF.search(answer) and int(result.get("score") or 0) < 85:
        result["passed"] = False
        result["score"] = min(int(result["score"]), 55)
        result["feedback"] = "Too generic. Tie it to a concrete buyer win from Company Information."
        result["tip"] = "Name a specific ICP pain, metric, or value prop from your company."
        result["dna_alignment"] = "generic fluff"
        result["model_answer"] = result.get("model_answer") or _MODEL_ANSWER_BY_LEVEL[level]
        result["why"] = result.get("why") or _WHY_BY_LEVEL[level]
    return result
