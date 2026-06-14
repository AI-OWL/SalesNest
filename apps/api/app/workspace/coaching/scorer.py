"""Score whether a pattern cluster needs admin attention."""

from __future__ import annotations

from app.workspace.coaching.contracts import PatternClusterV1

_SEVERITY_SCORE = {"low": 1.0, "medium": 2.0, "high": 3.5, "critical": 5.0}


def score_cluster(cluster: PatternClusterV1) -> PatternClusterV1:
    score = _SEVERITY_SCORE.get(cluster.severity, 1.0)
    score += min(cluster.signal_count, 10) * 0.35
    score += len(cluster.affected_profile_ids) * 0.5
    if cluster.attention_type == "needs_manager_attention":
        score += 1.5

    needs = (
        cluster.signal_count >= 2
        or cluster.severity in ("high", "critical")
        or (cluster.signal_count >= 1 and len(cluster.affected_profile_ids) >= 2)
        or score >= 4.0
    )
    return cluster.model_copy(update={"score": round(score, 2), "needs_attention": needs})
