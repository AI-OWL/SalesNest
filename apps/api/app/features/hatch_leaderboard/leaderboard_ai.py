"""LLM helpers for Hatch leaderboard insights (rank + peer)."""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, List

from app.config import settings

logger = logging.getLogger(__name__)


def _fallback_hatch_rank_insight(payload: Dict[str, Any]) -> Dict[str, Any]:
    axes = payload.get("axes") or []
    leading = bool(payload.get("leading_the_board"))
    rnk = int(payload.get("viewer_rank") or 0)
    xp = int(payload.get("viewer_xp") or 0)
    headline = "You're on the Hatch board" if rnk else "Your Hatch snapshot"
    if leading:
        headline = "You're leading the Hatch cohort — keep the pace"
    graph_notes = [
        "Hatch rank orders by XP from course completion and quiz performance.",
        "Compare modules, quiz average, blocks, streak, and learning speed to see where to focus next.",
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
        "subtitle": f"Rank #{rnk} · {xp:,} Hatch XP — shape shows how you compare on training habits.",
        "graph_annotations": graph_notes[:5],
        "deep_dive": [
            {
                "title": "Why Hatch XP matters",
                "body": "XP rewards finishing modules and strong quiz scores. Push completion and debrief misses to climb.",
            },
            {
                "title": "What to watch",
                "body": "If speed (blocks per day) lags, carve short daily blocks instead of occasional marathons.",
            },
        ],
        "next_actions": [
            "Finish the next module quiz with a score above your current average.",
            "Complete one extra content block today to protect your streak.",
            "Re-read the module that maps closest to your next customer conversation.",
        ],
    }


def _fallback_hatch_peer_insight(ctx: Dict[str, Any]) -> Dict[str, Any]:
    tn = ctx.get("target_name") or "This rep"
    return {
        "headline": f"{tn}'s Hatch training fingerprint",
        "their_edge": [
            "Strong finishers usually pair steady block completion with higher quiz averages.",
            "Look at Hatch XP — it signals consistent module closure and quiz performance.",
        ],
        "session_story": (
            "Their Hatch progress shows how they move through the curriculum. "
            "Mirror their block cadence, then aim to beat their quiz average on the next module."
        ),
        "your_playbook": [
            "Match their weekly block completion rhythm first.",
            "Re-run the weakest quiz until you clear their typical score band.",
        ],
        "bridge_the_gap": [
            "Pick one module where they are ahead and complete every reading block before the quiz.",
            "Schedule two short Hatch sessions this week instead of one long cram block.",
        ],
    }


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


async def generate_hatch_rank_insight_llm(payload: Dict[str, Any]) -> Dict[str, Any]:
    key = (settings.OPENAI_API_KEY or "").strip()
    if not key:
        return _fallback_hatch_rank_insight(payload)

    try:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=key)
        system = (
            "You are a senior sales enablement coach. This rep is ranked by their Hatch sales training course "
            "completion and quiz performance versus teammates in the same organization cohort. "
            "Use ONLY the numeric fields in payload (modules_completed, total_modules, module_completion_pct, "
            "scored_sessions, blocks_completed, quiz scores, XP, streak). Never invent or round completion to 100% "
            "unless module_completion_pct is actually 100. "
            "modules_completed counts finished Hatch modules only; scored_sessions is separate practice volume. "
            "Explain clearly why someone might rank where they do and how to improve. Be specific, encouraging, no fluff. "
            "Output valid JSON only."
        )
        user_prompt = json.dumps(
            {
                "task": "hatch_rank_narrative",
                "payload": payload,
                "schema": {
                    "headline": "string max 120 chars",
                    "subtitle": "string max 220 chars",
                    "graph_annotations": "3-5 short strings for UI tooltips over a radar",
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
        logger.warning("hatch leaderboard rank insight LLM failed: %s", e)
        return _fallback_hatch_rank_insight(payload)


async def generate_hatch_peer_insight_llm(ctx: Dict[str, Any]) -> Dict[str, Any]:
    key = (settings.OPENAI_API_KEY or "").strip()
    if not key:
        return _fallback_hatch_peer_insight(ctx)

    try:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=key)
        system = (
            "You coach sales reps going through Hatch sales training. Given the viewer and target rep's Hatch "
            "progress in context.viewer and context.target, explain the target's strengths, their learning trajectory, "
            "and concrete ways the viewer can close the gap. "
            "Use ONLY provided numbers (modules_completed, total_modules, module_completion_pct, scored_sessions, "
            "blocks_completed, quiz_avg_score, hatch_xp, streak_days). Never claim 100% module completion unless "
            "module_completion_pct is 100. "
            "Respect privacy: no invented personal details. Output valid JSON only."
        )
        user_prompt = json.dumps(
            {
                "task": "hatch_peer_deep_dive",
                "context": ctx,
                "schema": {
                    "headline": "string",
                    "their_edge": "4-6 bullets — what this person does well vs the viewer on Hatch training",
                    "session_story": "2-4 sentences on momentum / pattern in Hatch progress",
                    "your_playbook": "4-6 bullets for the viewer to match strengths",
                    "bridge_the_gap": "3-5 prioritized moves tied to specific Hatch behaviors",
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
        logger.warning("hatch leaderboard peer insight LLM failed: %s", e)
        return _fallback_hatch_peer_insight(ctx)
