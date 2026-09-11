"""Orchestrate Agent Briefing payload + owner mutations."""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any, Optional
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.ai_harness import (
    ApprovalGate,
    DecisionLogStore,
    HumanDecision,
    HumanReviewSampler,
    resolve_bulk_policy,
)
from app.ai_harness.approval.policy import capability_for_action
from app.features.auth.context import AuthContext
from app.features.client_compat import notification_feed as nf
from app.features.owner_portfolio import aggregates
from app.features.owner_portfolio import overview as overview_agg
from app.features.owner_portfolio.tenancy import (
    is_unit_in_group,
    list_child_dealerships,
    scope_units,
    selected_unit_id,
)
from app.models.company_dna import CompanyDna
from app.models.organizations import Organization

from .actions import build_action_items
from .algorithms import group_digest_by_day, parse_iso, sort_digest_entries, utcnow
from .digest import build_digest_entries, positive_highlight
from .history import (
    build_history_record_from_action_decision,
    build_history_record_from_digest_action,
    history_ledger,
    history_summary_strip,
)
from .state import (
    append_audit,
    append_history_record,
    load_state,
    save_state,
    upsert_action_state,
    upsert_entry_state,
)
from .types import ActionStatus, DigestActionType, OwnerActionTaken, RequestType

logger = logging.getLogger(__name__)

# Process-local harness services — decisions also persist on org settings audit log.
_approval_gate = ApprovalGate()
_decision_log = DecisionLogStore()
_review_sampler = HumanReviewSampler()


def _group(db: Session, auth: AuthContext) -> Organization:
    from app.features.owner_portfolio.service import ensure_group

    return ensure_group(db, auth)


def _load_dna_map(db: Session, units) -> dict:
    if not units:
        return {}
    try:
        rows = (
            db.query(CompanyDna).filter(CompanyDna.organization_id.in_([u.id for u in units])).all()
        )
        return {row.organization_id: row for row in rows}
    except Exception:
        db.rollback()
        return {}


def _signal_bundle(db: Session, group: Organization, auth: AuthContext | None = None):
    all_units = list_child_dealerships(db, group.id)
    selected = selected_unit_id(db, auth, group.id) if auth else None
    units = scope_units(all_units, selected)
    stores = aggregates.build_store_rows(db, units)
    manager_lag = aggregates.build_manager_lag(db, units)
    fingerprints = aggregates.build_fingerprints(db, units, stores, manager_lag)
    lms_by_org = overview_agg.load_lms_by_org(db, units)
    dna_map = _load_dna_map(db, units)
    risks = overview_agg.build_portfolio_risks(
        stores,
        units,
        manager_lag,
        fingerprints,
        group,
        include_resolved=False,
        lms_by_org=lms_by_org,
    )
    return units, stores, manager_lag, fingerprints, risks, lms_by_org, dna_map


def _feed_from_state(
    *,
    db: Session,
    stores,
    units,
    manager_lag,
    fingerprints,
    risks,
    state: dict[str, Any],
    lms_by_org,
    dna_map,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]], Optional[dict]]:
    digest = build_digest_entries(
        stores=stores,
        units=units,
        manager_lag=manager_lag,
        fingerprints=fingerprints,
        risks=risks,
        state=state,
        lms_by_org=lms_by_org,
        dna_map=dna_map,
    )
    actions = build_action_items(
        db=db,
        stores=stores,
        units=units,
        dna_map=dna_map,
        state=state,
    )
    history = history_ledger(
        digest_entries=digest,
        persisted=list(state.get("history") or []),
    )
    highlight = positive_highlight(stores)
    return digest, actions, history, highlight


def _maybe_dispatch(db: Session, group: Organization) -> None:
    try:
        from app.features.owner_portfolio.notifications.dispatcher import (
            dispatch_owner_notifications,
        )

        dispatch_owner_notifications(db, group)
    except Exception:
        logger.exception("Owner notification dispatch failed for group %s", group.id)


def briefing_payload(db: Session, auth: AuthContext, *, dispatch: bool = True) -> dict[str, Any]:
    group = _group(db, auth)
    state = load_state(group)
    units, stores, manager_lag, fingerprints, risks, lms_by_org, dna_map = _signal_bundle(
        db, group, auth
    )
    digest, actions, history, highlight = _feed_from_state(
        db=db,
        stores=stores,
        units=units,
        manager_lag=manager_lag,
        fingerprints=fingerprints,
        risks=risks,
        state=state,
        lms_by_org=lms_by_org,
        dna_map=dna_map,
    )

    now = utcnow()
    active_digest = [
        e for e in digest if not (e.get("is_snoozed") or e.get("owner_action") in {"dismissed"})
    ]
    sorted_digest = sort_digest_entries(
        active_digest,
        get_read_status=lambda e: str(e.get("read_status") or "unread"),
        get_severity=lambda e: int(e.get("severity") or 0),
        get_timestamp=lambda e: parse_iso(e.get("timestamp")) or now,
        get_id=lambda e: e["id"],
        get_snooze_until=lambda e: parse_iso(e.get("snooze_until")),
        now=now,
    )
    groups = group_digest_by_day(
        sorted_digest,
        get_timestamp=lambda e: parse_iso(e.get("timestamp")) or now,
        now=now,
    )
    unread = sum(1 for e in sorted_digest if e.get("read_status") == "unread")

    pending = [a for a in actions if a.get("status") == ActionStatus.PENDING.value]
    decided = [a for a in actions if a.get("status") != ActionStatus.PENDING.value]

    stores_out = [
        {
            "id": str(u.id),
            "name": u.name,
            "brand": getattr(u, "brand", None),
            "region": getattr(u, "location_region", None),
            "city": getattr(u, "location_city", None),
        }
        for u in units
    ]

    if dispatch:
        _maybe_dispatch(db, group)

    return {
        "group_name": group.name,
        "as_of": now.isoformat(),
        "unread_count": unread,
        "pending_approvals_count": len(pending),
        "stores": stores_out,
        "digest": {
            "unread_count": unread,
            "entries": sorted_digest,
            "groups": [{"label": label, "entries": ents} for label, ents in groups],
            "positive_highlight": (
                highlight
                if unread == 0 and not sorted_digest
                else (highlight if not sorted_digest else None)
            ),
        },
        "actions": {
            "pending": pending,
            "recently_decided": decided[:20],
        },
        "alerts_history": {
            "summary": history_summary_strip(history),
            "records": history,
        },
    }


def unread_count(db: Session, auth: AuthContext) -> dict[str, int]:
    payload = briefing_payload(db, auth, dispatch=False)
    return {
        "count": int(payload.get("unread_count") or 0),
        "pending_approvals": int(payload.get("pending_approvals_count") or 0),
    }


def _find_entry(digest: list[dict[str, Any]], entry_id: str) -> dict[str, Any]:
    match = next((e for e in digest if e["id"] == entry_id), None)
    if not match:
        raise HTTPException(status_code=404, detail="Briefing entry not found")
    return match


def act_on_digest_entry(
    db: Session,
    auth: AuthContext,
    entry_id: str,
    *,
    action: str,
    note: Optional[str] = None,
) -> dict[str, Any]:
    group = _group(db, auth)
    state = load_state(group)
    units, stores, manager_lag, fingerprints, risks, lms_by_org, dna_map = _signal_bundle(
        db, group, auth
    )
    digest, _, _, _ = _feed_from_state(
        db=db,
        stores=stores,
        units=units,
        manager_lag=manager_lag,
        fingerprints=fingerprints,
        risks=risks,
        state=state,
        lms_by_org=lms_by_org,
        dna_map=dna_map,
    )
    # Include dismissed for lookup
    all_digest = build_digest_entries(
        stores=stores,
        units=units,
        manager_lag=manager_lag,
        fingerprints=fingerprints,
        risks=risks,
        state=state,
        lms_by_org=lms_by_org,
        dna_map=dna_map,
    )
    entry = _find_entry(all_digest, entry_id)
    now = utcnow()

    owner_action: Optional[str] = None
    patch: dict[str, Any] = {"read_status": "read"}

    if action == DigestActionType.MARK_READ.value:
        pass
    elif action == DigestActionType.SNOOZE.value:
        owner_action = OwnerActionTaken.SNOOZED.value
        patch["snooze_until"] = (now + timedelta(days=7)).isoformat()
        patch["owner_action"] = owner_action
        patch["acted_at"] = now.isoformat()
    elif action == DigestActionType.MARK_REVIEWED.value:
        owner_action = OwnerActionTaken.MARKED_REVIEWED.value
        patch["owner_action"] = owner_action
        patch["acted_at"] = now.isoformat()
        patch["snooze_until"] = None
    elif action == DigestActionType.DISMISS.value:
        owner_action = OwnerActionTaken.DISMISSED.value
        patch["owner_action"] = owner_action
        patch["acted_at"] = now.isoformat()
        patch["snooze_until"] = None
    elif action == DigestActionType.PRIMARY.value:
        label = ""
        for a in entry.get("suggested_actions") or []:
            if a.get("action_type") == "primary":
                label = str(a.get("label") or "")
                break
        if "message" in label.lower():
            owner_action = OwnerActionTaken.MESSAGED_MANAGER.value
            _nudge_manager(db, group, entry, note)
        elif "approve" in label.lower():
            owner_action = OwnerActionTaken.APPROVED_UPDATE.value
        else:
            owner_action = OwnerActionTaken.MESSAGED_MANAGER.value
            _nudge_manager(db, group, entry, note)
        patch["owner_action"] = owner_action
        patch["acted_at"] = now.isoformat()
    else:
        raise HTTPException(status_code=400, detail=f"Unknown action: {action}")

    upsert_entry_state(state, entry_id, patch)
    append_audit(
        state,
        owner_id=auth.user_id,
        kind="digest_action",
        action=action,
        target_id=entry_id,
        payload={"owner_action": owner_action, "note": note},
    )
    if owner_action and owner_action != OwnerActionTaken.NO_ACTION.value:
        record = build_history_record_from_digest_action(
            entry={**entry, **patch},
            owner_action=owner_action,
            prior_history=list(state.get("history") or []),
        )
        append_history_record(state, record)

    save_state(db, group, state)
    return briefing_payload(db, auth)


def decide_action_item(
    db: Session,
    auth: AuthContext,
    action_id: str,
    *,
    decision: str,
    note: Optional[str] = None,
) -> dict[str, Any]:
    if decision not in {"approved", "declined"}:
        raise HTTPException(status_code=400, detail="decision must be approved or declined")

    group = _group(db, auth)
    state = load_state(group)
    units, stores, manager_lag, fingerprints, risks, lms_by_org, dna_map = _signal_bundle(
        db, group, auth
    )
    _, actions, _, _ = _feed_from_state(
        db=db,
        stores=stores,
        units=units,
        manager_lag=manager_lag,
        fingerprints=fingerprints,
        risks=risks,
        state=state,
        lms_by_org=lms_by_org,
        dna_map=dna_map,
    )
    item = next((a for a in actions if a["id"] == action_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="Action item not found")
    if item.get("status") != ActionStatus.PENDING.value:
        raise HTTPException(status_code=409, detail="Action item already decided")

    request_type = str(item.get("request_type") or RequestType.OTHER.value)
    # Blast-radius / never-bulk policy is enforced even on single decisions for logging.
    policy = resolve_bulk_policy(
        request_type=request_type,
        claimed_bulk_approvable=bool(item.get("is_bulk_approvable")),
        item=item,
    )

    now = utcnow()
    status = ActionStatus.APPROVED.value if decision == "approved" else ActionStatus.DECLINED.value

    # Service-layer approval record + prior-state snapshot (reversibility).
    prior = {
        "diff": item.get("diff"),
        "preview_data": item.get("preview_data"),
        "impact_estimate": item.get("impact_estimate"),
    }
    try:
        approval = _approval_gate.record_decision(
            action_id=action_id,
            tenant_id=str(group.id),
            decided_by=str(auth.user_id),
            decision=HumanDecision.APPROVED if decision == "approved" else HumanDecision.DECLINED,
            request_type=request_type,
            is_bulk=False,
            note=note,
            item=item,
            prior_state=prior if decision == "approved" else None,
            snapshot_kind=request_type,
        )
    except Exception as exc:  # ApprovalGateError
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    # Writes (DNA apply / module push) must call require_approval_before_write
    # with this action_id before mutating ground-truth content.
    if decision == "approved":
        _approval_gate.require_approval_before_write(
            action_id=action_id,
            tenant_id=str(group.id),
            request_type=request_type,
            item=item,
        )

    capability = capability_for_action(request_type)
    conf = float((item.get("confidence") or {}).get("score") or 0.7)
    agent_log = _decision_log.record(
        capability_id=capability,
        tenant_id=str(group.id),
        model="rule_engine",
        prompt_version="briefing_actions_v1",
        confidence=conf,
        human_decision=HumanDecision.APPROVED if decision == "approved" else HumanDecision.DECLINED,
        metadata={
            "action_id": action_id,
            "request_type": request_type,
            "approval_id": approval.approval_id,
            "requires_elevated_confirmation": policy.requires_elevated_confirmation,
        },
    )

    decline_alert = _review_sampler.record_owner_decision(
        capability_id=capability,
        request_type=request_type,
        decision=decision,
    )
    _review_sampler.enqueue_if_sampled(
        capability_id=capability,
        tenant_id=str(group.id),
        content_ref=action_id,
        original_decision=decision,
    )

    upsert_action_state(
        state,
        action_id,
        {
            "status": status,
            "decided_by": str(auth.user_id),
            "decided_at": now.isoformat(),
            "outcome_after_decision": note,
            "approval_id": approval.approval_id,
            "agent_decision_id": agent_log.decision_id,
            "prior_state_snapshot_id": approval.prior_state_snapshot_id,
        },
    )
    append_audit(
        state,
        owner_id=auth.user_id,
        kind="action_decision",
        action=decision,
        target_id=action_id,
        payload={
            "note": note,
            "request_type": request_type,
            "approval_id": approval.approval_id,
            "agent_decision_id": agent_log.decision_id,
            "decline_alert": decline_alert.message if decline_alert else None,
        },
    )
    record = build_history_record_from_action_decision(
        item=item,
        decision=decision,
        prior_history=list(state.get("history") or []),
    )
    # Same lineage as Alerts History — attach agent decision id.
    record["agent_decision_id"] = agent_log.decision_id
    append_history_record(state, record)
    save_state(db, group, state)
    return briefing_payload(db, auth)


def bulk_approve_actions(
    db: Session,
    auth: AuthContext,
    action_ids: list[str],
) -> dict[str, Any]:
    group = _group(db, auth)
    state = load_state(group)
    units, stores, manager_lag, fingerprints, risks, lms_by_org, dna_map = _signal_bundle(
        db, group, auth
    )
    _, actions, _, _ = _feed_from_state(
        db=db,
        stores=stores,
        units=units,
        manager_lag=manager_lag,
        fingerprints=fingerprints,
        risks=risks,
        state=state,
        lms_by_org=lms_by_org,
        dna_map=dna_map,
    )
    by_id = {a["id"]: a for a in actions}
    approved = 0
    skipped_policy = 0
    for aid in action_ids:
        item = by_id.get(aid)
        if not item or item.get("status") != ActionStatus.PENDING.value:
            continue
        request_type = str(item.get("request_type") or RequestType.OTHER.value)
        # Hard service-layer policy: multi-store actions are never bulk-approvable.
        policy = resolve_bulk_policy(
            request_type=request_type,
            claimed_bulk_approvable=bool(item.get("is_bulk_approvable")),
            item=item,
        )
        if not policy.is_bulk_approvable:
            skipped_policy += 1
            continue
        now = utcnow()
        prior = {
            "diff": item.get("diff"),
            "preview_data": item.get("preview_data"),
            "impact_estimate": item.get("impact_estimate"),
        }
        try:
            approval = _approval_gate.record_decision(
                action_id=aid,
                tenant_id=str(group.id),
                decided_by=str(auth.user_id),
                decision=HumanDecision.APPROVED,
                request_type=request_type,
                is_bulk=True,
                note="bulk_approved",
                item=item,
                prior_state=prior,
                snapshot_kind=request_type,
            )
            _approval_gate.require_approval_before_write(
                action_id=aid,
                tenant_id=str(group.id),
                request_type=request_type,
                item=item,
            )
        except Exception:
            skipped_policy += 1
            continue

        capability = capability_for_action(request_type)
        conf = float((item.get("confidence") or {}).get("score") or 0.7)
        agent_log = _decision_log.record(
            capability_id=capability,
            tenant_id=str(group.id),
            model="rule_engine",
            prompt_version="briefing_actions_v1",
            confidence=conf,
            human_decision=HumanDecision.APPROVED,
            metadata={"action_id": aid, "bulk": True, "approval_id": approval.approval_id},
        )
        _review_sampler.record_owner_decision(
            capability_id=capability,
            request_type=request_type,
            decision="approved",
        )
        _review_sampler.enqueue_if_sampled(
            capability_id=capability,
            tenant_id=str(group.id),
            content_ref=aid,
            original_decision="approved",
        )

        upsert_action_state(
            state,
            aid,
            {
                "status": ActionStatus.APPROVED.value,
                "decided_by": str(auth.user_id),
                "decided_at": now.isoformat(),
                "outcome_after_decision": "bulk_approved",
                "approval_id": approval.approval_id,
                "agent_decision_id": agent_log.decision_id,
                "prior_state_snapshot_id": approval.prior_state_snapshot_id,
            },
        )
        append_audit(
            state,
            owner_id=auth.user_id,
            kind="action_decision",
            action="approved",
            target_id=aid,
            payload={
                "bulk": True,
                "approval_id": approval.approval_id,
                "agent_decision_id": agent_log.decision_id,
            },
        )
        record = build_history_record_from_action_decision(
            item=item,
            decision="approved",
            prior_history=list(state.get("history") or []),
        )
        record["agent_decision_id"] = agent_log.decision_id
        append_history_record(state, record)
        approved += 1

    save_state(db, group, state)
    payload = briefing_payload(db, auth)
    payload["bulk_approved_count"] = approved
    payload["bulk_skipped_policy_count"] = skipped_policy
    return payload


def _nudge_manager(
    db: Session,
    group: Organization,
    entry: dict[str, Any],
    note: Optional[str],
) -> None:
    store_id = entry.get("store_id")
    if not store_id:
        return
    try:
        unit_id = UUID(str(store_id))
    except ValueError:
        return
    if not is_unit_in_group(db, group.id, unit_id):
        return
    mgr = overview_agg.resolve_manager_for_store(db, unit_id)
    if not mgr:
        return
    body = (note or "").strip() or (
        entry.get("headline") or "Group leadership flagged an item at your store in Agent Briefing."
    )
    item = {
        "id": f"owner_briefing_nudge:{entry.get('id')}",
        "type": "owner_nudge",
        "title": "Owner follow-up from Agent Briefing",
        "body": body,
        "entry_id": entry.get("id"),
    }
    od = mgr.onboarding_data if isinstance(mgr.onboarding_data, dict) else {}
    inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
    pushed = list(inbox.get("pushed_items") or [])
    pushed.append(item)
    mgr.onboarding_data = {**od, nf.INBOX_KEY: {**inbox, "pushed_items": pushed[-50:]}}
    db.add(mgr)
    db.flush()
