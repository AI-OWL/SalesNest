"""Detect coaching signals from structured workspace payloads."""

from __future__ import annotations

import logging
import uuid
from typing import Any, Dict, List, Optional

from app.config import settings
from app.workspace.coaching.contracts import CoachingSignalV1
from app.workspace.coaching.patterns import CHAT_PROVIDERS, match_patterns

logger = logging.getLogger(__name__)

_LLM_SYSTEM = """You analyze sales-team chat messages for coaching signals.
Return ONLY valid JSON:
{
  "signals": [
    {
      "pattern_tags": ["deal_loss"|"objection_failure"|"demo_mistake"|"pricing_pushback"|"client_escalation"|"follow_up_gap"|"competitor_loss"|"discovery_gap"|"closing_failure"|"general_struggle"],
      "severity": "low"|"medium"|"high",
      "attention_type": "needs_training"|"needs_manager_attention",
      "confidence": 0.0-1.0,
      "reason": "one sentence"
    }
  ]
}
If no coaching signal, return {"signals": []}. Focus on mistakes, objections, lost deals, client problems."""


async def detect_signals_from_payloads(
    payloads: List[dict],
    *,
    provider: Optional[str] = None,
    use_llm: bool = True,
) -> List[CoachingSignalV1]:
    signals: List[CoachingSignalV1] = []
    for p in payloads:
        text = _payload_text(p)
        if not text:
            continue
        prov = p.get("provider") or provider or ""
        rule_hits = match_patterns(text)
        if not rule_hits and prov not in CHAT_PROVIDERS:
            continue

        llm_hits: List[dict] = []
        if use_llm and settings.OPENAI_API_KEY and (rule_hits or prov in CHAT_PROVIDERS):
            llm_hits = await _llm_classify(text, prov)

        tags = {h["tag"] for h in rule_hits}
        for h in llm_hits:
            tags.update(h.get("pattern_tags") or [])

        if not tags:
            continue

        severity = _max_severity(rule_hits, llm_hits)
        attention = _pick_attention(rule_hits, llm_hits)
        content = p.get("content") or {}
        actor = content.get("actor") or {}
        signals.append(
            CoachingSignalV1(
                signal_id=str(uuid.uuid4()),
                provider=prov,
                external_id=str(p.get("external_id") or ""),
                pattern_tags=sorted(tags),
                severity=severity,
                snippet=(p.get("summary") or text)[:500],
                channel_label=content.get("channel_name")
                or content.get("space_display_name")
                or p.get("title"),
                occurred_at=p.get("occurred_at"),
                actor_external_id=actor.get("external_id"),
                actor_display_name=actor.get("display_name"),
                actor_email=actor.get("email") or p.get("actor"),
                profile_id=actor.get("profile_id"),
                confidence=_max_confidence(rule_hits, llm_hits),
                attention_type=attention,
                metadata={
                    "event_type": p.get("event_type"),
                    "rule_hits": rule_hits,
                    "llm_reason": (llm_hits[0].get("reason") if llm_hits else None),
                },
            )
        )
    return signals


def _payload_text(p: dict) -> str:
    parts = [
        str(p.get("summary") or ""),
        str((p.get("content") or {}).get("snippet") or ""),
        str(p.get("title") or ""),
    ]
    return " ".join(x for x in parts if x).strip()


def _max_severity(rule_hits: List[dict], llm_hits: List[dict]) -> str:
    order = {"low": 0, "medium": 1, "high": 2, "critical": 3}
    best = "low"
    for h in rule_hits + llm_hits:
        sev = h.get("severity", "low")
        if order.get(sev, 0) > order.get(best, 0):
            best = sev
    return best


def _pick_attention(rule_hits: List[dict], llm_hits: List[dict]) -> str:
    for h in rule_hits + llm_hits:
        if h.get("attention_type") == "needs_manager_attention":
            return "needs_manager_attention"
    return "needs_training"


def _max_confidence(rule_hits: List[dict], llm_hits: List[dict]) -> float:
    if rule_hits:
        base = 0.65
    else:
        base = 0.0
    for h in llm_hits:
        try:
            base = max(base, float(h.get("confidence", 0)))
        except (TypeError, ValueError):
            pass
    return min(base, 1.0)


async def _llm_classify(text: str, provider: str) -> List[dict]:
    try:
        from app.features.hatch_ai.llm import openai_chat_json

        user = f"Provider: {provider}\nMessage:\n{text[:2000]}"
        data = await openai_chat_json(_LLM_SYSTEM, user, temperature=0.1, timeout=25.0)
        if not isinstance(data, dict):
            return []
        return list(data.get("signals") or [])
    except Exception:
        logger.debug("LLM coaching classify skipped", exc_info=True)
        return []
