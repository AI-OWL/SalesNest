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
