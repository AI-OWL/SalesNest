"""
LLM-backed copy for leaderboard comparison (rank narrative + peer deep-dives).
Falls back to deterministic text when OPENAI_API_KEY is unset or the model errors.
"""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, List

from app.config import settings

logger = logging.getLogger(__name__)


def _fallback_rank_insight(payload: Dict[str, Any]) -> Dict[str, Any]:
    axes = payload.get("axes") or []
    leading = bool(payload.get("leading_the_board"))
    rnk = int(payload.get("viewer_rank") or 0)
    xp = int(payload.get("viewer_xp") or 0)
    headline = "You're on the board" if rnk else "Your competitive snapshot"
    if leading:
        headline = "You're leading — now compound the edge"
    graph_notes = [
        "Rank orders by lifetime XP from scored training, not just one good call.",
        "Lift average session score and streak days to climb without grinding blindly.",
    ]
    for a in axes[:3]:
        if isinstance(a, dict) and a.get("you") is not None and a.get("cohort") is not None:
            gap = int(a["you"]) - int(a["cohort"])
            if abs(gap) >= 8:
                graph_notes.append(
                    f"On {a.get('label', 'this axis')}, you're {gap:+d} pts vs cohort — "
                    f"{'lean in' if gap < 0 else 'ahead'}."
                )
                break
    return {
        "headline": headline,
        "subtitle": f"Rank #{rnk} · {xp:,} XP — compare shape vs cohort, then tighten your weakest spoke.",
        "graph_annotations": graph_notes[:5],
        "deep_dive": [
            {
                "title": "Why XP drives rank",
                "body": "Every scored session adds XP. Higher-quality runs typically award more — so volume and skill move you together.",
            },
            {
                "title": "What to watch",
                "body": "If efficiency (XP/session) lags, debrief results and re-run similar scenarios until scores lift.",
            },
        ],
        "next_actions": [
            "Schedule two short practices focused on your lowest radar spoke.",
            "End each call with one improvement from the AI debrief and apply it next time.",
        ],
    }


def recurring_session_notes(sessions: List[Dict[str, Any]], key: str, limit: int = 4) -> List[str]:
    """Most repeated strengths or improvements across scored sessions, first wording kept."""
    counts: Dict[str, int] = {}
    first: Dict[str, str] = {}
    for session in sessions or []:
        for note in session.get(key) or []:
            text = str(note).strip()
            norm = " ".join(text.lower().split())
            if not norm:
                continue
            counts[norm] = counts.get(norm, 0) + 1
            first.setdefault(norm, text)
    ranked = sorted(counts, key=lambda norm: -counts[norm])
    return [first[norm] for norm in ranked[:limit]]


def _fallback_coach_rep_insight(ctx: Dict[str, Any]) -> Dict[str, Any]:
    """Only what the rep's own sessions say. No canned coaching when the model is unavailable."""
    tn = ctx.get("target_name") or "This rep"
    sessions = ctx.get("recent_sessions") or []
    count = len(sessions)
    return {
        "headline": (
            f"From {tn}'s last {count} scored session{'s' if count != 1 else ''}." if count else ""
        ),
        "doing_well": recurring_session_notes(sessions, "strengths_sample"),
        "needs_work": recurring_session_notes(sessions, "improvements_sample"),
        "objections_focus": [],
        "playbook_coaching": [],
        "analysis": "",
        "coaching_actions": [],
        "best_performance_window": "",
        "customer_fit_strengths": [],
    }


def _fallback_peer_insight(ctx: Dict[str, Any]) -> Dict[str, Any]:
    tn = ctx.get("target_name") or "This rep"
    return {
        "headline": f"{tn}'s training fingerprint",
        "their_edge": [
            "Higher performers usually combine streak discipline with repeatable session quality.",
            "Look at XP per session — it signals whether they're grinding smart, not just often.",
        ],
        "session_story": (
            f"We summarized their recent scored sessions. Use it as a playbook: mirror their consistency, "
            f"then beat their peak score in your next run."
        ),
        "your_playbook": [
            "Match their weekly session count first — rank follows sustained activity.",
            "Aim your average score 5+ points above your current mean for two weeks.",
        ],
        "bridge_the_gap": [
            "Pick one scenario type they excel at and run it until your score stabilizes higher.",
            "Steal their habit: short sessions after each debrief beat occasional marathon practices.",
        ],
    }


async def generate_rank_insight_llm(payload: Dict[str, Any]) -> Dict[str, Any]:
    key = (settings.OPENAI_API_KEY or "").strip()
    if not key:
        return _fallback_rank_insight(payload)

    try:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=key)
        system = (
            "You are a senior sales enablement coach. The product leaderboard ranks users by lifetime XP from "
            "scored voice training. Explain clearly why someone might rank where they do and how to improve. "
            "Be specific, encouraging, no fluff. Output valid JSON only."
        )
        user_prompt = json.dumps(
            {
                "task": "rank_narrative",
                "payload": payload,
                "schema": {
                    "headline": "string max 120 chars",
                    "subtitle": "string max 220 chars",
                    "graph_annotations": "3-5 short strings for UI tooltips over a radar (why this user sits here)",
                    "deep_dive": [{"title": "string", "body": "string"}],
                    "next_actions": ["3-5 actionable bullets"],
                },
            },
            ensure_ascii=False,
        )
        resp = await client.chat.completions.create(
            model="gpt-4o-mini",
            temperature=0.35,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user_prompt},
            ],
        )
        raw = (resp.choices[0].message.content or "").strip()
        data = json.loads(raw)
        return {
            "headline": str(data.get("headline") or "")[:200],
            "subtitle": str(data.get("subtitle") or "")[:400],
            "graph_annotations": _as_str_list(data.get("graph_annotations"))[:8],
            "deep_dive": _as_sections(data.get("deep_dive")),
            "next_actions": _as_str_list(data.get("next_actions"))[:8],
        }
    except Exception as e:
        logger.warning("leaderboard rank insight LLM failed: %s", e)
        return _fallback_rank_insight(payload)


async def generate_peer_insight_llm(ctx: Dict[str, Any]) -> Dict[str, Any]:
    key = (settings.OPENAI_API_KEY or "").strip()
    if not key:
        return _fallback_peer_insight(ctx)

    try:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=key)
        system = (
            "You coach sales reps. Given two users' stats and one user's recent session scores, explain the "
            "target user's strengths, trajectory, and concrete ways the viewer can catch up. "
            "Respect privacy: no invented personal details. Output valid JSON only."
        )
        user_prompt = json.dumps(
            {
                "task": "peer_deep_dive",
                "context": ctx,
                "schema": {
                    "headline": "string",
                    "their_edge": "4-6 bullets — what this person does well vs the viewer",
                    "session_story": "2-4 sentences on momentum / pattern in recent sessions",
                    "your_playbook": "4-6 bullets for the viewer to match strengths",
                    "bridge_the_gap": "3-5 bullets — prioritized moves",
                },
            },
            ensure_ascii=False,
        )
        resp = await client.chat.completions.create(
            model="gpt-4o-mini",
            temperature=0.4,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user_prompt},
            ],
        )
        raw = (resp.choices[0].message.content or "").strip()
        data = json.loads(raw)
        return {
            "headline": str(data.get("headline") or "")[:200],
            "their_edge": _as_str_list(data.get("their_edge"))[:10],
            "session_story": str(data.get("session_story") or "")[:2000],
            "your_playbook": _as_str_list(data.get("your_playbook"))[:10],
            "bridge_the_gap": _as_str_list(data.get("bridge_the_gap"))[:10],
        }
    except Exception as e:
        logger.warning("leaderboard peer insight LLM failed: %s", e)
        return _fallback_peer_insight(ctx)


COACHING_ACTIONS_RULE = (
    "coaching_actions must only use what the manager can do in SalesNest today: "
    "(1) create a Training Hub practice scenario and assign it to this rep (e.g. a buyer who pushes back on price); "
    "(2) assign a course or module from the library, which also lands on the rep's Work Board; "
    "(3) review the rep's scored practice sessions and skill analytics to track a specific skill; "
    "(4) set a practice target, like a number of scored scenarios on a skill before a given week ends. "
    "Never suggest call recordings, listening to or sharing recordings, shadowing, ride-alongs, 1:1 meetings, "
    "playbook documents, or any tool not listed. "
)


async def generate_coach_rep_insight_llm(ctx: Dict[str, Any]) -> Dict[str, Any]:
    key = (settings.OPENAI_API_KEY or "").strip()
    if not key:
        return _fallback_coach_rep_insight(ctx)

    try:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=key)
        system = (
            "You are a sales enablement coach helping a team lead (owner) coach a sales rep. "
            "The viewer does NOT practice on this leaderboard — give manager-facing coaching only. "
            "Use the rep's stats and recent session snippets (strengths/improvements). "
            "Cover objections handling, playbook alignment, what is going well, and concrete ways the lead can help training. "
            "Every bullet must be backed by a number in target or a strength/improvement in recent_sessions. "
            "Never mention meetings, attitude, enthusiasm, willingness, or anything else not in the data. "
            "A rank or XP of 0 is not a strength. When evidence is thin, return fewer bullets or an empty list. "
            "Do not invent CRM deals or personal facts. "
            "recent_sessions carries a completed_at timestamp per session — only call out a best_performance_window "
            "if several sessions cluster in the same time-of-day/day-of-week band and that band scores noticeably "
            "higher than the rest; otherwise return an empty string. For customer_fit_strengths, only name a "
            "customer/objection/deal type if it recurs across multiple scenario titles or strength samples; a single "
            "session is never enough evidence — return an empty list rather than guess. "
            + COACHING_ACTIONS_RULE
            + "Output valid JSON only."
        )
        user_prompt = json.dumps(
            {
                "task": "owner_coach_rep",
                "context": ctx,
                "schema": {
                    "headline": "string — one line",
                    "doing_well": "3-5 bullets — strengths / momentum",
                    "needs_work": "3-5 bullets — what the rep is doing poorly, from repeated session improvements; plain and specific",
                    "objections_focus": "3-6 bullets — objection themes / gaps to coach from session data",
                    "playbook_coaching": "3-6 bullets — tie to sales playbook / process",
                    "analysis": "2-5 sentences — narrative synthesis for the manager",
                    "coaching_actions": (
                        "3-5 bullets — next steps the manager takes inside SalesNest, each using one of the "
                        "allowed tools and naming the specific skill from the session data"
                    ),
                    "best_performance_window": (
                        "string, one short clause, or empty — a recurring time-of-day/day-of-week pattern in "
                        "when this rep's scored sessions run highest, only if the timestamps actually show one"
                    ),
                    "customer_fit_strengths": (
                        "0-4 bullets — the kinds of customers, objections, or deal types this rep handles best, "
                        "drawn only from recurring scenario titles or strength samples"
                    ),
                },
            },
            ensure_ascii=False,
        )
        resp = await client.chat.completions.create(
            model="gpt-4o-mini",
            temperature=0.35,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user_prompt},
            ],
        )
        raw = (resp.choices[0].message.content or "").strip()
        data = json.loads(raw)
        return {
            "headline": str(data.get("headline") or "")[:200],
            "doing_well": _as_str_list(data.get("doing_well"))[:10],
            "needs_work": _as_str_list(data.get("needs_work"))[:10]
            or recurring_session_notes(ctx.get("recent_sessions") or [], "improvements_sample"),
            "objections_focus": _as_str_list(data.get("objections_focus"))[:12],
            "playbook_coaching": _as_str_list(data.get("playbook_coaching"))[:12],
            "analysis": str(data.get("analysis") or "")[:4000],
            "coaching_actions": _as_str_list(data.get("coaching_actions"))[:12],
            "best_performance_window": str(data.get("best_performance_window") or "")[:200],
            "customer_fit_strengths": _as_str_list(data.get("customer_fit_strengths"))[:6],
        }
    except Exception as e:
        logger.warning("coach rep insight LLM failed: %s", e)
        return _fallback_coach_rep_insight(ctx)


def _as_str_list(val: Any) -> List[str]:
    if val is None:
        return []
    if isinstance(val, list):
        return [str(x).strip() for x in val if str(x).strip()]
    if isinstance(val, str):
        return [val.strip()] if val.strip() else []
    return [str(val)]


def _as_sections(val: Any) -> List[Dict[str, str]]:
    out: List[Dict[str, str]] = []
    if not isinstance(val, list):
        return out
    for item in val:
        if isinstance(item, dict):
            t = str(item.get("title") or "").strip()
            b = str(item.get("body") or "").strip()
            if t or b:
                out.append({"title": t or "Insight", "body": b})
    return out[:8]
