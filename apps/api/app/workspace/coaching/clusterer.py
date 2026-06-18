"""Cluster coaching signals by pattern theme."""

from __future__ import annotations

from collections import defaultdict
from typing import Dict, List

from app.workspace.coaching.contracts import CoachingSignalV1, PatternClusterV1

_TAG_LABELS = {
    "deal_loss": "Lost deals",
    "objection_failure": "Objection handling",
    "demo_mistake": "Demo mistakes",
    "pricing_pushback": "Pricing pushback",
    "client_escalation": "Client escalation",
    "follow_up_gap": "Follow-up gaps",
    "competitor_loss": "Competitor losses",
    "discovery_gap": "Discovery gaps",
    "closing_failure": "Closing challenges",
    "general_struggle": "General struggles",
}

_TAG_FOCUS = {
    "deal_loss": "Post-mortem discipline and recovery plays after lost deals.",
    "objection_failure": "Reframe objections with value-first language and proof points.",
    "demo_mistake": "Demo structure, discovery tie-in, and next-step control.",
    "pricing_pushback": "Hold price with ROI framing; avoid premature discounting.",
    "client_escalation": "De-escalation, expectation setting, and manager alignment.",
    "follow_up_gap": "Persistent follow-up cadence without being pushy.",
    "competitor_loss": "Competitive differentiation and trap-setting questions.",
    "discovery_gap": "Pain discovery and qualification before pitching.",
    "closing_failure": "Trial closes, urgency, and handling 'need to think about it'.",
    "general_struggle": "Targeted skill refresh based on recent team chatter.",
}


def cluster_signals(signals: List[CoachingSignalV1]) -> List[PatternClusterV1]:
    buckets: Dict[str, List[CoachingSignalV1]] = defaultdict(list)
    for sig in signals:
        primary = sig.pattern_tags[0] if sig.pattern_tags else "general_struggle"
        buckets[primary].append(sig)

    clusters: List[PatternClusterV1] = []
    for tag, items in buckets.items():
        providers = sorted({s.provider for s in items})
        profile_ids = sorted({s.profile_id for s in items if s.profile_id})
        severity = _cluster_severity(items)
        attention = (
            "needs_manager_attention"
            if any(s.attention_type == "needs_manager_attention" for s in items)
            else "needs_training"
        )
        evidence = [
            {
                "snippet": s.snippet,
                "provider": s.provider,
                "channel": s.channel_label,
                "actor": s.actor_display_name or s.actor_email,
                "profile_id": s.profile_id,
                "occurred_at": s.occurred_at.isoformat() if s.occurred_at else None,
                "tags": s.pattern_tags,
            }
            for s in items[:8]
        ]
        label = _TAG_LABELS.get(tag, tag.replace("_", " ").title())
        rep_phrase = (
            f"{len(profile_ids)} rep{'s' if len(profile_ids) != 1 else ''}"
            if profile_ids
            else "the team"
        )
        clusters.append(
            PatternClusterV1(
                pattern_key=tag,
                pattern_tags=[tag],
                title=f"{label} ({len(items)} signal{'s' if len(items) != 1 else ''})",
                summary=(
                    f"Detected {len(items)} coaching signal(s) across {', '.join(providers)}. "
                    f"{rep_phrase} may need support with {label.lower()}."
                ),
                suggested_focus=_TAG_FOCUS.get(tag, "Focused practice on this recurring theme."),
                signal_count=len(items),
                severity=severity,
                attention_type=attention,
                providers=providers,
                affected_profile_ids=profile_ids,
                evidence=evidence,
            )
        )
    return clusters


def _cluster_severity(signals: List[CoachingSignalV1]) -> str:
    order = {"low": 0, "medium": 1, "high": 2, "critical": 3}
    best = "low"
    for s in signals:
        if order.get(s.severity, 0) > order.get(best, 0):
            best = s.severity
    if len(signals) >= 3 and order.get(best, 0) < 2:
        return "high"
    return best
