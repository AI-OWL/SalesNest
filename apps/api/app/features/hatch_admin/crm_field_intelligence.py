"""
CRM field intelligence for admin analytics.

Pulls real Company DNA objection/lost-stage snapshots and workspace ingest
event_type tallies. Does not invent deal-stage funnels or objection
occurrence counts when the sync only stored names / heuristic frequency.
"""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.features.hatch_admin.monitoring_schemas import (
    CrmDnaFlowStage,
    CrmFieldIntelligence,
    CrmFieldObjectionRow,
    CrmKnowledgeCategoryRow,
    CrmLostStageRow,
)
from app.models.company_dna import CompanyDna
from app.models.playground_scenarios import PlaygroundScenario
from app.models.profiles import Profile
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession
from app.models.workspace import WorkspaceIngestEvent

_EVENT_CATEGORY: list[tuple[str, str, tuple[str, ...]]] = [
    ("product_docs", "Product docs", ("drive.", "document", "file")),
    ("competitive", "Competitive intel", ("competitor", "battle")),
    ("call_recordings", "Call / deal signals", ("crm.", "call", "deal")),
    ("process_docs", "Process & conversation", ("slack.", "gmail.", "message", "email")),
]


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (s or "").lower()).strip()


def _tokens(s: str) -> set[str]:
    return {t for t in _norm(s).split() if len(t) > 2}


def _match_scenario(
    objection: str, scenarios: list[tuple[str, str]]
) -> Optional[str]:
    """Return best-matching scenario title, or None."""
    obj_tokens = _tokens(objection)
    if not obj_tokens or not scenarios:
        return None
    best_title: Optional[str] = None
    best_score = 0
    for title, hay in scenarios:
        hits = len(obj_tokens & _tokens(hay))
        # Prefer literal substring hits
        if _norm(objection)[:24] and _norm(objection)[:24] in _norm(hay):
            hits += 3
        if hits > best_score:
            best_score = hits
            best_title = title
    return best_title if best_score >= 2 else None


def _gap_action(
    *,
    text: str,
    scenario_exists: bool,
    team_avg: Optional[float],
) -> str:
    if not scenario_exists and team_avg is None:
        return f"Create a Training Hub drill for “{text[:40]}”"
    if not scenario_exists:
        return "Assign / create a matching scenario"
    if team_avg is not None and team_avg < 60:
        return "Coach objections — score is weak"
    if team_avg is not None and team_avg < 70:
        return "Reinforce with targeted practice"
    return "Coverage looks healthy — keep practicing"


def _freq_weight(label: str) -> int:
    if label == "very_common":
        return 3
    if label == "common":
        return 2
    if label == "occasional":
        return 1
    return 0


def _extract_objections(dna: Optional[CompanyDna]) -> tuple[list[dict[str, Any]], str]:
    if dna is None:
        return [], "none"
    profile = dna.objections_profile if isinstance(dna.objections_profile, list) else []
    rows: list[dict[str, Any]] = []
    for i, item in enumerate(profile):
        if isinstance(item, dict):
            text = str(item.get("text") or item.get("objection") or "").strip()
            freq = str(item.get("frequency") or "unknown").strip().lower()
        elif isinstance(item, str):
            text = item.strip()
            freq = "unknown"
        else:
            continue
        if not text:
            continue
        rows.append({"text": text[:240], "frequency": freq or "unknown", "rank": i})
    if rows:
        return rows, "dna_profile"

    insights = dna.ai_insights if isinstance(dna.ai_insights, dict) else {}
    enrich = insights.get("crm_enrichment") if isinstance(insights.get("crm_enrichment"), dict) else {}
    raw = enrich.get("crm_objections") or []
    if isinstance(raw, list):
        for i, item in enumerate(raw):
            text = str(item).strip() if not isinstance(item, dict) else str(
                item.get("text") or item.get("objection") or ""
            ).strip()
            if not text:
                continue
            freq = (
                "very_common"
                if i < 8
                else "common"
                if i < 20
                else "occasional"
            )
            rows.append({"text": text[:240], "frequency": freq, "rank": i})
    return rows, ("crm_enrichment" if rows else "none")


def _extract_lost_stages(dna: Optional[CompanyDna]) -> tuple[list[CrmLostStageRow], Optional[int]]:
    if dna is None:
        return [], None
    insights = dna.ai_insights if isinstance(dna.ai_insights, dict) else {}
    enrich = insights.get("crm_enrichment") if isinstance(insights.get("crm_enrichment"), dict) else {}
    deals_analyzed = enrich.get("deals_analyzed")
    deals_n = int(deals_analyzed) if deals_analyzed is not None else None
    raw = enrich.get("top_lost_stages") or []
    stages: list[CrmLostStageRow] = []
    if isinstance(raw, list):
        for i, item in enumerate(raw[:8]):
            if isinstance(item, dict):
                name = str(item.get("stage") or item.get("name") or "").strip()
                count = item.get("count")
                count_i = int(count) if count is not None else None
            else:
                name = str(item).strip()
                count_i = None
            if not name:
                continue
            stages.append(CrmLostStageRow(stage=name[:120], count=count_i, rank=i))
    return stages, deals_n


def _knowledge_rows(
    db: Session,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
) -> list[CrmKnowledgeCategoryRow]:
    rows = (
        db.query(
            WorkspaceIngestEvent.event_type,
            func.count(WorkspaceIngestEvent.id),
            func.max(WorkspaceIngestEvent.occurred_at),
            func.max(WorkspaceIngestEvent.created_at),
        )
        .filter(WorkspaceIngestEvent.organization_id == organization_id)
        .filter(WorkspaceIngestEvent.created_at >= start_dt)
        .filter(WorkspaceIngestEvent.created_at <= end_dt)
        .group_by(WorkspaceIngestEvent.event_type)
        .all()
    )
    buckets: dict[str, dict[str, Any]] = {
        key: {"label": label, "count": 0, "last": None}
        for key, label, _ in _EVENT_CATEGORY
    }
    buckets["other"] = {"label": "Other ingest", "count": 0, "last": None}

    for event_type, cnt, occurred, created in rows:
        et = (event_type or "").lower()
        matched = "other"
        for key, _label, needles in _EVENT_CATEGORY:
            if any(n in et for n in needles):
                matched = key
                break
        buckets[matched]["count"] += int(cnt or 0)
        last = occurred or created
        prev = buckets[matched]["last"]
        if last is not None and (prev is None or last > prev):
            buckets[matched]["last"] = last

    out: list[CrmKnowledgeCategoryRow] = []
    for key, meta in buckets.items():
        if meta["count"] <= 0 and key == "other":
            continue
        if meta["count"] <= 0:
            continue
        out.append(
            CrmKnowledgeCategoryRow(
                category=key,
                label=str(meta["label"]),
                event_count=int(meta["count"]),
                last_ingested_at=meta["last"],
            )
        )
    out.sort(key=lambda r: -r.event_count)
    return out


def _team_objection_score(
    db: Session,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
) -> Optional[float]:
    avg = (
        db.query(func.avg(SessionScore.objection_handling_score))
        .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
        .join(Profile, Profile.id == TrainingSession.user_id)
        .filter(Profile.organization_id == organization_id)
        .filter(TrainingSession.created_at >= start_dt)
        .filter(TrainingSession.created_at <= end_dt)
        .filter(SessionScore.objection_handling_score.isnot(None))
        .scalar()
    )
    if avg is None:
        return None
    return round(float(avg), 1)


def _scenario_corpus(db: Session, organization_id: UUID) -> list[tuple[str, str]]:
    rows = (
        db.query(PlaygroundScenario.title, PlaygroundScenario.description)
        .filter(PlaygroundScenario.organization_id == organization_id)
        .filter(PlaygroundScenario.is_active.is_(True))
        .limit(200)
        .all()
    )
    out: list[tuple[str, str]] = []
    for title, desc in rows:
        t = str(title or "").strip() or "Scenario"
        hay = f"{t} {desc or ''}"
        out.append((t, hay))
    return out


def build_crm_field_intelligence(
    db: Session,
    *,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
    deals_in_dna: int,
    objections_in_dna: int,
    connected_crms: int,
) -> CrmFieldIntelligence:
    dna = (
        db.query(CompanyDna)
        .filter(CompanyDna.organization_id == organization_id)
        .one_or_none()
    )
    raw_objs, source = _extract_objections(dna)
    lost_stages, deals_analyzed = _extract_lost_stages(dna)
    knowledge = _knowledge_rows(db, organization_id, start_dt, end_dt)
    scenarios = _scenario_corpus(db, organization_id)
    team_avg = _team_objection_score(db, organization_id, start_dt, end_dt)

    objections: list[CrmFieldObjectionRow] = []
    matched_scenarios = 0
    for item in raw_objs[:12]:
        text = str(item["text"])
        match = _match_scenario(text, scenarios)
        exists = match is not None
        if exists:
            matched_scenarios += 1
        objections.append(
            CrmFieldObjectionRow(
                text=text,
                frequency_label=str(item.get("frequency") or "unknown"),
                rank=int(item.get("rank") or 0),
                scenario_exists=exists,
                scenario_title=match,
                team_avg_score=team_avg if exists or team_avg is not None else team_avg,
                gap_action=_gap_action(
                    text=text, scenario_exists=exists, team_avg=team_avg
                ),
            )
        )

    stages_have_counts = any(s.count is not None for s in lost_stages)

    # DNA flow: CRM deals → extracted objections → mapped to DNA → used in scenarios
    flow = [
        CrmDnaFlowStage(
            id="deals",
            label="CRM deals",
            count=deals_in_dna or (deals_analyzed or 0),
            populated=(deals_in_dna > 0) or (deals_analyzed or 0) > 0,
            detail=(
                f"{deals_in_dna} from last sync"
                if deals_in_dna > 0
                else (
                    f"{deals_analyzed} analyzed in enrichment"
                    if deals_analyzed
                    else (
                        "Connect CRM and run Sync now"
                        if connected_crms > 0
                        else "No CRM connected"
                    )
                )
            ),
        ),
        CrmDnaFlowStage(
            id="extracted",
            label="Objections extracted",
            count=len(raw_objs) or objections_in_dna,
            populated=len(raw_objs) > 0 or objections_in_dna > 0,
            detail=(
                f"{len(raw_objs)} in Company DNA"
                if raw_objs
                else (
                    f"{objections_in_dna} counter only — texts not in DNA yet"
                    if objections_in_dna > 0
                    else "No objections extracted from deals"
                )
            ),
        ),
        CrmDnaFlowStage(
            id="mapped",
            label="Mapped to DNA",
            count=objections_in_dna if objections_in_dna > 0 else len(raw_objs),
            populated=objections_in_dna > 0 or source == "dna_profile",
            detail=(
                "objections_profile populated"
                if source == "dna_profile"
                else (
                    "In crm_enrichment snapshot"
                    if source == "crm_enrichment"
                    else "Not mapped into DNA profile"
                )
            ),
        ),
        CrmDnaFlowStage(
            id="scenarios",
            label="Used in scenarios",
            count=matched_scenarios,
            populated=matched_scenarios > 0,
            detail=(
                f"{matched_scenarios} of {len(objections)} objections match a Training Hub scenario"
                if objections
                else "No objections to match yet"
            ),
        ),
    ]

    return CrmFieldIntelligence(
        objections=objections,
        objections_source=source,
        lost_stages=lost_stages,
        stages_have_counts=stages_have_counts,
        knowledge=knowledge,
        dna_flow=flow,
        deals_analyzed=deals_analyzed,
    )
