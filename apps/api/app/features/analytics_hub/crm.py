"""CRM deals kept for analytics.

The CRM pullers only kept aggregate stats, so each successful pull now leaves a compact
snapshot of its deals here, with the owner matched to a rep in the same rooftop.
"""

from __future__ import annotations

import logging
import math
import re
from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Any, Iterable, Optional
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.database import get_db_session
from app.features.team.org_rep_roster import org_sales_rep_clause
from app.models.company_dna import CompanyDna
from app.models.crm_connections import CRMConnection
from app.models.profiles import Profile
from app.models.workspace import AgentMemoryEntry, WorkspaceConnection, WorkspaceIngestEvent

logger = logging.getLogger(__name__)

# ponytail: one JSON snapshot per rooftop (a pull returns at most 500 deals). Move to a
# crm_deals table if pulls grow past a few thousand.
KIND = "crm_deals"
KEY = "snapshot"
MAX_STORED = 3000
DEAL_PROVIDERS = ("hubspot", "salesforce")

STAGES = ("lead", "appointment", "show", "closed_won")
_SHOW = re.compile(
    r"\bshow(ed|n|room|up)?\b|attended|visited|test[\s_-]?drive|demo(ed|nstration)?\b"
    r"|presentation|proposal|quote|negotiat|contract|decision|desking|write[\s_-]?up",
    re.I,
)
_APPOINTMENT = re.compile(r"appoint|appt|scheduled|booked|meeting[\s_-]?set", re.I)


@dataclass
class Deal:
    id: str
    org_id: UUID
    rep_id: Optional[UUID]
    outcome: str  # won | lost | open
    stage: str
    amount: Optional[float]
    closed_on: Optional[date]
    created_on: Optional[date]
    name: str = ""

    @property
    def day(self) -> Optional[date]:
        """Closed deals sit on their close date, open ones on the day they were created."""
        if self.outcome == "open":
            return self.created_on or self.closed_on
        return self.closed_on or self.created_on

    @property
    def explicit_stage(self) -> Optional[int]:
        """Index of the middle funnel stage this deal's CRM stage names, if any."""
        if self.outcome != "open":
            return None
        if _APPOINTMENT.search(self.stage) and not re.search(r"show|attend", self.stage, re.I):
            return 1
        return 2 if _SHOW.search(self.stage) else None

    @property
    def reached(self) -> int:
        return 3 if self.outcome == "won" else self.explicit_stage or 0


def _norm(value: Optional[str]) -> str:
    return " ".join(re.findall(r"[a-z0-9]+", (value or "").lower()))


def _day(value: Any) -> Optional[date]:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value)[:10]) if value else None
    except ValueError:
        return None


def _amount(value: Any) -> Optional[float]:
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if math.isfinite(n) and n >= 0 else None


def _outcome(raw: dict) -> str:
    if raw.get("is_won") is True:
        return "won"
    if raw.get("is_closed") is True:
        return "lost"
    s = _norm(str(raw.get("outcome") or raw.get("status") or raw.get("stage") or ""))
    s = s.replace(" ", "")
    if s in ("won", "closedwon"):
        return "won"
    if s in ("lost", "closedlost"):
        return "lost"
    return "open"


def owner_index(rows: Iterable[tuple[UUID, Optional[str], Optional[str]]]) -> dict[str, UUID]:
    """Email and full name -> rep. Names shared by two reps match nobody."""
    rows = list(rows)
    names = Counter(_norm(n) for _, _, n in rows)
    index = {_norm(n): uid for uid, _, n in rows if _norm(n) and names[_norm(n)] == 1}
    index.update({e.strip().lower(): uid for uid, e, _ in rows if e})
    return index


def match_owner(index: dict[str, UUID], email: Any, name: Any) -> Optional[UUID]:
    return index.get(str(email or "").strip().lower()) or index.get(_norm(str(name or "")))


def _snapshot_q(db: Session, org_ids):
    return db.query(AgentMemoryEntry).filter(
        AgentMemoryEntry.organization_id.in_(list(org_ids)),
        AgentMemoryEntry.profile_id.is_(None),
        AgentMemoryEntry.memory_kind == KIND,
        AgentMemoryEntry.memory_key == KEY,
    )


def _index_for(db: Session, org_id: UUID) -> dict[str, UUID]:
    return owner_index(
        db.query(Profile.id, Profile.email, Profile.full_name).filter(org_sales_rep_clause(org_id))
    )


def save_deals(org_id: UUID, deals: list) -> None:
    """Merge a pull into the snapshot. Never fails the pull that called it."""
    try:
        with get_db_session() as db:
            db.execute(
                text("SELECT pg_advisory_xact_lock(hashtext(:k))"), {"k": f"crm_deals:{org_id}"}
            )
            index = _index_for(db, org_id)
            row = _snapshot_q(db, [org_id]).first()
            merged = {d["id"]: d for d in ((row.content or {}).get("deals", []) if row else [])}
            for d in deals:
                rep = match_owner(index, d.owner_email, d.owner_name)
                key = f"{d.source}:{d.deal_id}"
                merged.pop(key, None)
                merged[key] = {
                    "id": key,
                    "name": (d.name or "")[:200],
                    "stage": d.stage_label or d.stage,
                    "outcome": d.closed_outcome or d.outcome,
                    "amount": d.amount,
                    "close_date": d.close_date,
                    "created_date": d.created_date,
                    "rep_id": str(rep) if rep else None,
                }
            content = {"deals": list(merged.values())[-MAX_STORED:]}
            now = datetime.now(timezone.utc)
            if row:
                row.content, row.updated_at = content, now
            else:
                db.add(
                    AgentMemoryEntry(
                        organization_id=org_id,
                        memory_kind=KIND,
                        memory_key=KEY,
                        content=content,
                        created_at=now,
                        updated_at=now,
                    )
                )
    except Exception:
        logger.warning("CRM deal snapshot not saved for org %s", org_id, exc_info=True)


def _deal(org_id: UUID, key: str, raw: dict, rep_id: Optional[UUID], name: str = "") -> Deal:
    return Deal(
        id=key,
        org_id=org_id,
        rep_id=rep_id,
        outcome=_outcome(raw),
        stage=str(raw.get("stage") or ""),
        amount=_amount(raw.get("amount")),
        closed_on=_day(raw.get("close_date") or raw.get("closedate")),
        created_on=_day(raw.get("created_date")),
        name=str(raw.get("name") or name or ""),
    )


def _uuid(value: Any) -> Optional[UUID]:
    try:
        return UUID(str(value)) if value else None
    except ValueError:
        return None


def load_deals(db: Session, org_ids: list[UUID]) -> list[Deal]:
    out: dict[tuple[UUID, str], Deal] = {}
    for org_id, content in _snapshot_q(db, org_ids).with_entities(
        AgentMemoryEntry.organization_id, AgentMemoryEntry.content
    ):
        for raw in (content or {}).get("deals", []):
            out[(org_id, raw["id"])] = _deal(org_id, raw["id"], raw, _uuid(raw.get("rep_id")))
    covered = {org for org, _ in out}
    rest = [o for o in org_ids if o not in covered]
    if not rest:
        return list(out.values())

    E = WorkspaceIngestEvent
    for org_id, provider, ext, rep, name, payload in db.query(
        E.organization_id, E.provider, E.external_id, E.subject_profile_id, E.snippet, E.payload
    ).filter(E.organization_id.in_(rest), E.event_type.in_(("crm.deal", "crm.opportunity"))):
        key = f"{provider}:{ext}"
        out[(org_id, key)] = _deal(org_id, key, payload or {}, rep, name or "")

    for org_id, crm in db.query(
        CompanyDna.organization_id, CompanyDna.ai_insights["crm_enrichment"]
    ).filter(CompanyDna.organization_id.in_(rest)):
        if not isinstance(crm, dict) or any(o == org_id for o, _ in out):
            continue
        samples = crm.get("deals_sample") or crm.get("deals") or []
        if not isinstance(samples, list) or not samples:
            continue
        index = _index_for(db, org_id)
        for i, raw in enumerate(samples):
            if isinstance(raw, dict):
                rep = _uuid(raw.get("rep_id")) or match_owner(
                    index, raw.get("owner_email"), raw.get("owner_name")
                )
                key = str(raw.get("deal_id") or raw.get("id") or i)
                out[(org_id, key)] = _deal(org_id, key, raw, rep)
    return list(out.values())


def connected_orgs(db: Session, org_ids: list[UUID]) -> tuple[set[UUID], set[UUID]]:
    """(rooftops with a connected CRM, rooftops whose deals can be pulled on demand)."""
    live = ("connected", "syncing")
    rows = (
        db.query(CRMConnection.organization_id, CRMConnection.provider)
        .filter(CRMConnection.organization_id.in_(org_ids), CRMConnection.status.in_(live))
        .all()
    )
    ws = db.query(WorkspaceConnection.organization_id).filter(
        WorkspaceConnection.organization_id.in_(org_ids),
        WorkspaceConnection.connection_kind == "crm",
        WorkspaceConnection.status.in_(live),
    )
    connected = {o for o, _ in rows} | {o for (o,) in ws}
    return connected, {o for o, p in rows if p in DEAL_PROVIDERS}
