"""LLM helpers for Hatch leaderboard insights (rank + peer)."""

from __future__ import annotations

import json
import logging
import re
from typing import Any, Dict, List

from app.config import settings

logger = logging.getLogger(__name__)

_NO_BRAND_RULE = "Never use the words 'Hatch' or 'cohort'. Say 'training', 'course', 'training XP', or 'your team' instead. "
_STRENGTHS_RULE = (
    "Strength bullets are read by the rep, so write them the way a good sales manager would praise a rep: "
    "about selling skills and habits (how they open, discover needs, handle objections, close, stay consistent). "
    "Build them from the practice strengths lists first; those are what scorers actually praised. "
    "Strength bullets must NOT recite metrics: no counts, percentages, XP, scores, modules, or blocks. "
    "Only include a strength the data supports; if there are no practice strengths, use at most one "
    "habit-level line (e.g. showing up consistently) and only if the data shows it. "
)
_BRAND = re.compile(r"\bHatch(?:'s)?\s*", re.IGNORECASE)
_COHORT = re.compile(r"\b(?:the |your )?cohort(s?)\b", re.IGNORECASE)


def strip_brand(value: Any) -> Any:
    """Reps never see internal terms (product name, 'cohort'), even if the model slips them in."""
    if isinstance(value, str):
        text = _COHORT.sub(
            lambda m: "your team" + ("s" if m.group(1) else ""), _BRAND.sub("", value)
        )
        return re.sub(r"\s{2,}", " ", text).strip()
    if isinstance(value, list):
        return [strip_brand(v) for v in value]
    if isinstance(value, dict):
        return {k: strip_brand(v) for k, v in value.items()}
    return value


def _fallback_hatch_rank_insight(payload: Dict[str, Any]) -> Dict[str, Any]:
    leading = bool(payload.get("leading_the_board"))
    rnk = int(payload.get("viewer_rank") or 0)
    xp = int(payload.get("viewer_xp") or 0)
    headline = "You're on the board" if rnk else "Your training snapshot"
    if leading:
        headline = "You're leading your team, keep the pace"
    return {
        "headline": headline,
        "subtitle": f"Rank #{rnk} · {xp:,} training XP — shape shows how you compare on training habits.",
        "graph_annotations": list(payload.get("what_went_well_in_practice") or [])[:4],
        "deep_dive": [
            {
                "title": "Why training XP matters",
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
        "headline": f"{tn}'s training fingerprint",
        "their_edge": list(ctx.get("target_what_went_well_in_practice") or [])[:4],
        "session_story": (
            "Their training progress shows how they move through the curriculum. "
            "Mirror their block cadence, then aim to beat their quiz average on the next module."
        ),
        "your_playbook": [
            "Match their weekly block completion rhythm first.",
            "Re-run the weakest quiz until you clear their typical score band.",
        ],
        "bridge_the_gap": [
            "Pick one module where they are ahead and complete every reading block before the quiz.",
            "Schedule two short training sessions this week instead of one long cram block.",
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
            "You are a senior sales enablement coach. This rep is ranked by their sales training course "
            "completion and quiz performance versus teammates on the same team. "
            + _NO_BRAND_RULE
            + _STRENGTHS_RULE
            + "Use ONLY the numeric fields in payload (modules_completed, total_modules, module_completion_pct, "
            "scored_sessions, blocks_completed, quiz scores, XP, streak). Never invent or round completion to 100% "
            "unless module_completion_pct is actually 100. "
            "modules_completed counts finished course modules only; scored_sessions is separate practice volume. "
            "Focus on what the rep is doing well and how to keep it going. Be specific, encouraging, no fluff. "
            "Every line must be supported by payload (numbers or practice strengths). Never mention meetings, attitude, enthusiasm, or "
            "anything not in the data. A value of 0 is not a strength. When evidence is thin, return fewer items. "
            "Output valid JSON only."
        )
        user_prompt = json.dumps(
            {
                "task": "rank_narrative",
                "payload": payload,
                "schema": {
                    "headline": "string max 120 chars",
                    "subtitle": "string max 220 chars",
                    "graph_annotations": (
                        "2-4 short strengths addressed to the rep as 'you', drawn from "
                        "payload.what_went_well_in_practice; skills and habits only, no numbers"
                    ),
                    "deep_dive": [
                        {
                            "title": "short label",
                            "body": (
                                "1-2 sentences summarizing what is working for the rep and why; no numbers, "
                                "the UI already states their progress counts right before this"
                            ),
                        }
                    ],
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
        return strip_brand(
            {
                "headline": str(data.get("headline") or "")[:200],
                "subtitle": str(data.get("subtitle") or "")[:400],
                "graph_annotations": _as_str_list(data.get("graph_annotations"))[:8],
                "deep_dive": _as_sections(data.get("deep_dive")),
                "next_actions": _as_str_list(data.get("next_actions"))[:8],
            }
        )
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
            "You coach sales reps going through sales training. Given the viewer and target rep's training "
            "progress in context.viewer and context.target, explain the target's strengths, their learning trajectory, "
            "and concrete ways the viewer can close the gap. "
            + _NO_BRAND_RULE
            + _STRENGTHS_RULE
            + "Use ONLY provided numbers (modules_completed, total_modules, module_completion_pct, scored_sessions, "
            "blocks_completed, quiz_avg_score, hatch_xp, streak_days). Never claim 100% module completion unless "
            "module_completion_pct is 100. "
            "Respect privacy: no invented personal details. Every bullet must be supported by context (numbers or practice strengths). "
            "Never mention meetings, attitude, enthusiasm, or anything not in the data. A value of 0 is not a strength. "
            "When evidence is thin, return fewer bullets. Output valid JSON only."
        )
        user_prompt = json.dumps(
            {
                "task": "peer_deep_dive",
                "context": ctx,
                "schema": {
                    "headline": "string",
                    "their_edge": (
                        "2-4 short strengths of the target, drawn from context.target_what_went_well_in_practice; "
                        "selling skills and habits only, no numbers. The viewer is reading about a teammate, so "
                        "write in third person with the target's first name or 'they', never 'you'"
                    ),
                    "session_story": "2-4 sentences on momentum / pattern in their training progress",
                    "your_playbook": "4-6 bullets for the viewer to match strengths",
                    "bridge_the_gap": "3-5 prioritized moves tied to specific training behaviors",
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
        return strip_brand(
            {
                "headline": str(data.get("headline") or "")[:200],
                "their_edge": _as_str_list(data.get("their_edge"))[:10],
                "session_story": str(data.get("session_story") or "")[:2000],
                "your_playbook": _as_str_list(data.get("your_playbook"))[:10],
                "bridge_the_gap": _as_str_list(data.get("bridge_the_gap"))[:10],
            }
        )
    except Exception as e:
        logger.warning("hatch leaderboard peer insight LLM failed: %s", e)
        return _fallback_hatch_peer_insight(ctx)
