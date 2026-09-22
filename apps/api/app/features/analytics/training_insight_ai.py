"""
OpenAI-backed coaching readouts for Hatch analytics insight modals.

Reuses the same underlying session aggregates as the analytics GET endpoints.
Style fit: headline + summary + bullets. Weak spots / strengths: the model must
return structured theme lists (weak_themes / strength_themes) synthesized from
that evidence — not just a prose summary.
"""

from __future__ import annotations

import json
import logging
import time
from collections import Counter, defaultdict
from typing import Any, Dict, List, Literal, Optional

from sqlalchemy import desc

from app.config import settings
from app.database import get_db_session
from app.features.gamification.xp_ledger import coerce_user_uuid
from app.features.hatch_ai.llm import openai_chat_json
from app.models import Persona, SessionScore, TrainingSession
from app.prompts.coach_voice import COACH_VOICE_RULES

logger = logging.getLogger(__name__)

InsightKind = Literal["style_fit", "weak_spots", "strengths"]

_INSIGHT_AI_CACHE: Dict[str, tuple[float, Dict[str, Any]]] = {}
INSIGHT_AI_TTL_SEC = 30 * 60


def _score_label(score: float) -> str:
    if score >= 80:
        return "Strong"
    if score >= 65:
        return "Good"
    if score >= 50:
        return "Average"
    return "Needs work"


def _normalize_disc_letter(raw: Optional[str]) -> Optional[str]:
    if raw is None or not str(raw).strip():
        return None
    c = str(raw).strip().upper()[:1]
    return c if c in frozenset({"D", "I", "S", "C"}) else None


_DISC_BUCKET_NAME = {
    "D": "D — Dominant",
    "I": "I — Influential",
    "S": "S — Steady",
    "C": "C — Conscientious",
}


def _severity_for_score(score: float) -> str:
    if score < 50:
        return "hot"
    if score < 70:
        return "warm"
    return "cold"


def _load_personas(uid: object) -> List[Dict[str, Any]]:
    uid = coerce_user_uuid(uid)
    with get_db_session() as db:
        rows = (
            db.query(SessionScore.overall_score, Persona.disc_type)
            .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
            .join(Persona, Persona.id == TrainingSession.persona_id)
            .filter(TrainingSession.user_id == uid)
            .all()
        )
    buckets: Dict[str, List[float]] = defaultdict(list)
    for overall, disc_type in rows:
        if overall is None:
            continue
        letter = _normalize_disc_letter(disc_type)
        if letter is None:
            continue
        buckets[letter].append(float(overall))
    personas: List[Dict[str, Any]] = []
    for letter, scores in buckets.items():
        if not scores:
            continue
        avg = round(sum(scores) / len(scores), 1)
        personas.append(
            {
                "name": _DISC_BUCKET_NAME[letter],
                "disc": letter,
                "score": avg,
                "label": _score_label(avg),
                "session_count": len(scores),
            }
        )
    personas.sort(key=lambda x: x["score"], reverse=True)
    return personas[:8]


def _load_friction(uid: str) -> List[Dict[str, Any]]:
    uid = coerce_user_uuid(uid)
    counts: Counter[str] = Counter()
    score_samples: Dict[str, List[float]] = defaultdict(list)
    with get_db_session() as db:
        rows = (
            db.query(SessionScore.feedback, SessionScore.overall_score)
            .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
            .filter(TrainingSession.user_id == uid)
            .all()
        )
    has_structured_data = False
    for feedback, overall in rows:
        if not isinstance(feedback, dict):
            continue
        details = feedback.get("objections", {}).get("details", [])
        if not isinstance(details, list):
            continue
        for item in details:
            if not isinstance(item, dict):
                continue
            text = str(item.get("objection") or "").strip()
            if not text:
                continue
            has_structured_data = True
            if item.get("overcome"):
                continue
            counts[text] += 1
            if overall is not None:
                score_samples[text].append(float(overall))

    if not has_structured_data:
        _GENERIC_MARKERS = {
            "practice more",
            "improve scores",
            "focus on",
            "work on",
            "consider",
            "try to",
            "aim to",
            "remember to",
            "make sure",
            "be sure",
            "always ",
            "never ",
            "you should",
            "you could",
            "it is important",
            "it's important",
            "ensure that",
        }
        with get_db_session() as db:
            fallback_rows = (
                db.query(SessionScore.improvements, SessionScore.overall_score)
                .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
                .filter(TrainingSession.user_id == uid)
                .all()
            )
        for improvements, overall in fallback_rows:
            if not isinstance(improvements, list):
                continue
            for item in improvements:
                text = str(item or "").strip()
                if not text or len(text) < 30:
                    continue
                text_lower = text.lower()
                if any(marker in text_lower for marker in _GENERIC_MARKERS):
                    continue
                counts[text] += 1
                if overall is not None:
                    score_samples[text].append(float(overall))

    objections: List[Dict[str, Any]] = []
    for text, freq in counts.most_common(8):
        samples = score_samples.get(text, [])
        avg = (sum(samples) / len(samples)) if samples else 65.0
        objections.append(
            {
                "text": text,
                "severity": _severity_for_score(avg),
                "frequency": int(freq),
                "avg_score_when_present": round(avg, 1),
            }
        )
    return objections


def _load_golden(uid: str) -> List[Dict[str, Any]]:
    uid = coerce_user_uuid(uid)
    with get_db_session() as db:
        rows = (
            db.query(SessionScore.strengths, SessionScore.overall_score)
            .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
            .filter(TrainingSession.user_id == uid)
            .all()
        )
    counts: Counter[str] = Counter()
    score_samples: Dict[str, List[float]] = defaultdict(list)
    for strengths, overall in rows:
        strength_list = strengths if isinstance(strengths, list) else []
        for s in strength_list:
            text = str(s or "").strip()
            if not text or len(text) < 8:
                continue
            label = text[:120]
            counts[label] += 1
            if overall is not None:
                try:
                    score_samples[label].append(float(overall))
                except (TypeError, ValueError):
                    pass
    patterns: List[Dict[str, Any]] = []
    for title, freq in counts.most_common(5):
        samples = score_samples.get(title, [])
        avg_score = int(round(sum(samples) / len(samples))) if samples else 0
        patterns.append(
            {
                "title": title,
                "frequency": int(freq),
                "avg_score_when_present": avg_score,
            }
        )
    return patterns


def _load_improvement_snippets(uid: str, max_items: int = 28, max_len: int = 220) -> List[str]:
    """Recent coaching improvement lines — extra context for weak-spot synthesis."""
    uid = coerce_user_uuid(uid)
    out: List[str] = []
    seen: set[str] = set()
    with get_db_session() as db:
        rows = (
            db.query(SessionScore.improvements)
            .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
            .filter(TrainingSession.user_id == uid)
            .order_by(desc(TrainingSession.started_at))
            .limit(100)
            .all()
        )
    for (improvements,) in rows:
        if not isinstance(improvements, list):
            continue
        for item in improvements:
            text = str(item or "").strip()
            if len(text) < 24:
                continue
            text = text[:max_len]
            if text in seen:
                continue
            seen.add(text)
            out.append(text)
            if len(out) >= max_items:
                return out
    return out


def _rule_based_insight(
    kind: InsightKind,
    *,
    personas: Optional[List[Dict[str, Any]]] = None,
    objections: Optional[List[Dict[str, Any]]] = None,
    patterns: Optional[List[Dict[str, Any]]] = None,
) -> Optional[Dict[str, Any]]:
    """Local readout so the modal always has coaching when aggregates exist."""
    if kind == "style_fit" and personas:
        ranked = sorted(personas, key=lambda p: float(p.get("score") or 0))
        weakest = ranked[0]
        strongest = ranked[-1]
        w_name = str(weakest.get("name") or "that style")
        s_name = str(strongest.get("name") or "another style")
        w_score = int(round(float(weakest.get("score") or 0)))
        s_score = int(round(float(strongest.get("score") or 0)))
        return {
            "headline": f"Strongest with {s_name}",
            "summary": (
                f"You average {s_score} with {s_name} buyers and {w_score} with {w_name}. "
                "Add a few scored reps on the lower style."
            ),
            "bullets": [
                f"Run two practice calls as a {w_name} buyer this week.",
                "Lead with one question that matches that style before you pitch.",
            ],
            "weak_themes": [],
            "strength_themes": [],
            "used_llm": False,
            "error": None,
        }
    if kind == "weak_spots" and objections:
        top = objections[0]
        label = str(top.get("text") or "this objection").strip()[:80]
        themes = []
        for item in objections[:4]:
            text = str(item.get("text") or "").strip()
            if not text:
                continue
            sev = str(item.get("severity") or "warm")
            if sev not in {"hot", "warm", "cold"}:
                sev = "warm"
            freq = int(item.get("frequency") or 1)
            themes.append(
                {
                    "label": text[:80],
                    "severity": sev,
                    "why": f"Showed up in {freq} scored session{'s' if freq != 1 else ''} when scores dipped.",
                }
            )
        return {
            "headline": "Where scores slip",
            "summary": f"“{label}” is the pattern that shows up most with weaker scores.",
            "bullets": [
                "Acknowledge the concern in one sentence before you answer.",
                "Ask what it would take for this not to be a blocker.",
            ],
            "weak_themes": themes,
            "strength_themes": [],
            "used_llm": False,
            "error": None,
        }
    if kind == "strengths" and patterns:
        themes = []
        for item in patterns[:4]:
            title = str(item.get("title") or "").strip()
            if not title:
                continue
            themes.append(
                {
                    "title": title[:80],
                    "body": str(item.get("body") or "Keep using this on tougher calls.").strip(),
                    "badge": str(item.get("badge") or "Strength"),
                }
            )
        if not themes:
            return None
        return {
            "headline": "What you already do well",
            "summary": f"Your debriefs keep repeating “{themes[0]['title']}”. Lean on it on purpose.",
            "bullets": [
                "Name this strength before your next call so you use it on purpose.",
                "Reuse the same opener or proof point in a harder scenario.",
            ],
            "weak_themes": [],
            "strength_themes": themes,
            "used_llm": False,
            "error": None,
        }
    return None


def _empty_response(kind: InsightKind, reason: str) -> Dict[str, Any]:
    canned = {
        "style_fit": {
            "headline": "Add persona practice",
            "summary": "Run scored calls with D, I, S, and C buyers to unlock style comparisons.",
            "bullets": [
                "Pick one DISC style you rarely practice.",
                "Complete 2 scored sessions this week.",
            ],
        },
        "weak_spots": {
            "headline": "No objection themes yet",
            "summary": reason,
            "bullets": [
                "Finish scored sessions so debriefs can capture unresolved objections.",
                "Re-open this panel after your next few practice calls.",
            ],
        },
        "strengths": {
            "headline": "Strengths will appear here",
            "summary": reason,
            "bullets": [
                "Keep completing scored practice — we tally repeated strengths from debriefs.",
                "Check back after a handful of sessions.",
            ],
        },
    }
    row = canned[kind]
    return {
        "headline": row["headline"],
        "summary": row["summary"],
        "bullets": row["bullets"],
        "weak_themes": [],
        "strength_themes": [],
        "used_llm": False,
        "error": None,
    }


_SYSTEM_STYLE_FIT = (
    """You are a concise sales coach for a B2B rep reviewing DISC practice scores.
You receive ONLY structured JSON metrics (personas with disc letter, score, label, session_count).
Output a single JSON object with exactly these keys:
- "headline": string, max 6 words — one clear focus (usually the weakest DISC style to improve).
- "summary": ONE sentence only, max 16 words. State strongest vs weakest style with scores. No filler.
- "bullets": array of exactly 2 strings. Each max 10 words. Concrete next practice actions for the gap style.
- "weak_themes": always [] (empty array).
- "strength_themes": always [] (empty array).

Rules: Rep must read this in under 5 seconds. Do not repeat the full score table — the UI shows bars.
Use second person ("you"). No markdown. Plain sales language only.
"""
    + COACH_VOICE_RULES
)


_SYSTEM_WEAK_SPOTS = f"""You are a sales manager reviewing practice data. Input JSON has "objections" (detected phrases + frequency + severity hot/warm/cold from scores)
and optional "coaching_snippets" (improvement lines from debriefs).

Output ONE JSON object with exactly these keys:
- "headline": string, max 10 words.
- "summary": always "" (empty string — do not write a paragraph).
- "bullets": array of 2 to 4 short next-step actions for practice.
- "weak_themes": array of 4 to 8 objects (REQUIRED if objections is non-empty). Each object:
  - "label": short theme name (max 12 words), sales-language, synthesize clusters — do not paste a full long quote as the only label.
  - "severity": one of "hot", "warm", "cold" (infer from input severities and score impact).
  - "why": one sentence, grounded in the evidence (mention frequency or score pattern when relevant).
- "strength_themes": always [].

Rules: Every theme must be traceable to the input. No invented call transcripts. No markdown. Plain sales language only.
{COACH_VOICE_RULES}"""


_SYSTEM_STRENGTHS = f"""You are a sales manager reviewing practice data. Input JSON has "patterns" (strength phrases from debriefs + frequency + avg scores).

Output ONE JSON object with exactly these keys:
- "headline": string, max 10 words.
- "summary": always "" (empty string).
- "bullets": array of 2 to 4 short actions to compound these strengths on live deals.
- "weak_themes": always [].
- "strength_themes": array of 3 to 6 objects (REQUIRED if patterns is non-empty). Each object:
  - "title": concise theme title (may merge similar raw phrases).
  - "body": exactly 2 sentences explaining the strength and how to use it.
  - "badge": short label like "Signature strength" or "Emerging strength".

Rules: Ground every theme in the input patterns. No markdown. Plain sales language only.
{COACH_VOICE_RULES}"""


def _parse_weak_themes(raw: Any) -> List[Dict[str, Any]]:
    if not isinstance(raw, list):
        return []
    out: List[Dict[str, Any]] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        label = str(item.get("label") or "").strip()
        if not label:
            continue
        sev = str(item.get("severity") or "warm").strip().lower()
        if sev not in ("hot", "warm", "cold"):
            sev = "warm"
        why = str(item.get("why") or "").strip()
        out.append(
            {
                "label": label[:200],
                "severity": sev,
                "why": why[:500],
            }
        )
        if len(out) >= 10:
            break
    return out


def _parse_strength_themes(raw: Any) -> List[Dict[str, Any]]:
    if not isinstance(raw, list):
        return []
    out: List[Dict[str, Any]] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        title = str(item.get("title") or "").strip()
        if not title:
            continue
        body = str(item.get("body") or "").strip()
        badge = str(item.get("badge") or "").strip() or "Strength"
        out.append(
            {
                "title": title[:160],
                "body": body[:800],
                "badge": badge[:80],
            }
        )
        if len(out) >= 8:
            break
    return out


async def run_insight_coach(user_id: str, kind: InsightKind) -> Dict[str, Any]:
    uid = coerce_user_uuid(user_id)
    cache_key = f"insight_ai:v3:{uid}:{kind}"
    now = time.time()
    hit = _INSIGHT_AI_CACHE.get(cache_key)
    if hit and (now - hit[0]) < INSIGHT_AI_TTL_SEC:
        body = {**hit[1]}
        body.setdefault("weak_themes", [])
        body.setdefault("strength_themes", [])
        return {**body, "cached": True}

    personas: Optional[List[Dict[str, Any]]] = None
    objections: Optional[List[Dict[str, Any]]] = None
    patterns: Optional[List[Dict[str, Any]]] = None
    snippets: List[str] = []

    if kind == "style_fit":
        personas = _load_personas(uid)
        if not personas:
            out = _empty_response(
                kind,
                "There are not enough persona-linked scored sessions yet to compare DISC styles.",
            )
            _INSIGHT_AI_CACHE[cache_key] = (now, {k: v for k, v in out.items() if k != "cached"})
            return {**out, "cached": False}
        payload = {"kind": "style_fit", "personas": personas}
        user_msg = (
            "Give a ultra-brief DISC coaching readout from this JSON. "
            "Focus on the lowest-scoring style and one concrete way to improve.\n"
            + json.dumps(payload, indent=2)
        )
    elif kind == "weak_spots":
        objections = _load_friction(uid)
        if not objections:
            out = _empty_response(
                kind,
                "No unresolved objection phrases were found in stored session feedback yet.",
            )
            _INSIGHT_AI_CACHE[cache_key] = (now, {k: v for k, v in out.items() if k != "cached"})
            return {**out, "cached": False}
        snippets = _load_improvement_snippets(uid)
        payload = {"kind": "weak_spots", "objections": objections}
        if snippets:
            payload["coaching_snippets"] = snippets[:24]
        user_msg = (
            "Synthesize weak_themes from this JSON. Severity hot/warm/cold in objections reflects typical scores when that phrase appeared. "
            "Use coaching_snippets only to sharpen themes — do not quote them verbatim as labels.\n"
            + json.dumps(payload, indent=2)
        )
    else:
        patterns = _load_golden(uid)
        if not patterns:
            out = _empty_response(
                kind,
                "No repeated strength phrases were found in stored session debriefs yet.",
            )
            _INSIGHT_AI_CACHE[cache_key] = (now, {k: v for k, v in out.items() if k != "cached"})
            return {**out, "cached": False}
        payload = {"kind": "strengths", "patterns": patterns}
        user_msg = (
            "Synthesize strength_themes from this JSON (pattern titles, frequencies, avg scores when present). "
            "Merge similar raw titles into clearer coaching themes.\n"
            + json.dumps(payload, indent=2)
        )

    local = _rule_based_insight(
        kind, personas=personas, objections=objections, patterns=patterns
    )

    if not settings.OPENAI_API_KEY:
        out = local or _empty_response(kind, "Personalized coaching isn’t configured yet.")
        _INSIGHT_AI_CACHE[cache_key] = (now, {k: v for k, v in out.items() if k != "cached"})
        return {**out, "cached": False}

    if kind == "style_fit":
        system = _SYSTEM_STYLE_FIT
    elif kind == "weak_spots":
        system = _SYSTEM_WEAK_SPOTS
    else:
        system = _SYSTEM_STRENGTHS

    try:
        parsed = await openai_chat_json(system, user_msg, temperature=0.35, timeout=45.0)
    except Exception as e:
        logger.warning("insight_ai_openai_failed kind=%s err=%s", kind, e)
        out = local or {
            "headline": "Coach readout",
            "summary": "We could not generate an AI readout right now. Your practice details below are still yours to use.",
            "bullets": [],
            "weak_themes": [],
            "strength_themes": [],
            "used_llm": False,
            "error": "llm_failed",
        }
        return {**out, "cached": False}

    headline = str(parsed.get("headline") or "").strip()
    summary = str(parsed.get("summary") or "").strip()
    raw_bullets = parsed.get("bullets")
    bullets: List[str] = []
    if isinstance(raw_bullets, list):
        for b in raw_bullets:
            s = str(b).strip()
            if s:
                bullets.append(s)
    bullets = bullets[:5]
    if kind == "style_fit":
        bullets = bullets[:2]

    weak_themes = _parse_weak_themes(parsed.get("weak_themes"))
    strength_themes = _parse_strength_themes(parsed.get("strength_themes"))

    if kind == "style_fit":
        weak_themes = []
        strength_themes = []
        if len(summary) > 120:
            summary = summary[:117].rsplit(" ", 1)[0] + "…"
        if not summary:
            summary = "Your scores vary by buyer style — add reps where you're lowest."
    else:
        summary = ""

    out = {
        "headline": headline or "Coach readout",
        "summary": summary,
        "bullets": bullets,
        "weak_themes": weak_themes,
        "strength_themes": strength_themes,
        "used_llm": True,
        "error": None,
    }
    _INSIGHT_AI_CACHE[cache_key] = (now, out)
    return {**out, "cached": False}
