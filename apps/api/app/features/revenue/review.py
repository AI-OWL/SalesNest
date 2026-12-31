"""Human-in-the-loop queue. Nothing proposed by AI reaches a deal, CRM, or inbox unapproved."""

from __future__ import annotations

import logging
import math
from datetime import date
from typing import Optional
from uuid import UUID

import httpx
from pydantic import ValidationError

from app.core.config import settings
from app.core.database import get_db_session
from app.features.admin_portal.service import Ctx, audit, js, one, q, run

from . import crm_bridge
from . import schemas as s
from .service import (
    calls_by_id,
    context,
    deal,
    email_enabled,
    log_touch,
    scope,
    stakeholders,
    synced,
)

logger = logging.getLogger(__name__)

PAYLOADS = {"email": s.EmailPayload, "crm_field": s.CrmPayload, "forecast": s.ForecastPayload}
EMAILS_PER_DAY = 50


def clean(kind: str, payload: dict) -> dict:
    try:
        out = PAYLOADS[kind].model_validate(payload).model_dump(mode="json")
    except ValidationError as e:
        err = e.errors()[0]
        raise ValueError(f"{'.'.join(map(str, err['loc'])) or kind}: {err['msg']}") from e
    for f in out.get("fields", []):
        if f["field"] == "close_date":
            try:
                f["value"] = date.fromisoformat(f["value"]).isoformat()
            except ValueError:
                raise ValueError("Close date must look like 2027-03-31") from None
        elif f["field"] == "value":
            try:
                n = float(f["value"].replace(",", "").lstrip("$"))
            except ValueError:
                n = math.nan
            if not 0 <= n <= 1e12:
                raise ValueError("Deal value must be a number")
            f["value"] = f"{n:.2f}"
        elif f["field"] == "next_steps":
            f["value"] = f["value"][:500]
    return out


def _checked(c: Ctx, d: dict, kind: str, payload: dict) -> dict:
    out = clean(kind, payload)
    if kind == "email":
        known = {p["email"].lower() for p in stakeholders(c, d) if p["email"]}
        if set(out["to"]) - known:
            raise ValueError("Emails can only go to stakeholders on this deal")
    return out


def enqueue(
    c: Ctx,
    d: dict,
    kind: str,
    title: str,
    payload: dict,
    evidence: list,
    source: str,
    key: Optional[str] = None,
) -> Optional[UUID]:
    """Stage a proposal. CRM fields on synced deals go through the CRM write-back pipeline."""
    payload = _checked(c, d, kind, payload)
    if kind == "crm_field" and synced(d):
        return crm_bridge.stage(c, d, payload["fields"], evidence)
    row = one(
        c.db,
        """INSERT INTO review_queue_items (org_id, deal_id, rep_id, kind, title,
               proposed_payload, evidence_json, source, dedupe_key)
           VALUES (:org, :d, :r, :k, :t, CAST(:p AS jsonb), CAST(:e AS jsonb), :s, :key)
           ON CONFLICT DO NOTHING RETURNING id""",
        org=c.org_id,
        d=d["id"],
        r=d["owner_id"] or c.user_id,
        k=kind,
        t=title[:200],
        p=js(payload),
        e=js(evidence),
        s=source,
        key=key,
    )
    return row["id"] if row else None


_ITEM = """SELECT r.*, d.title AS deal_title, d.owner_id FROM review_queue_items r
    JOIN deals d ON d.id = r.deal_id WHERE r.org_id = :org AND d.deleted_at IS NULL"""


def _out(c: Ctx, rows: list[dict]) -> list[dict]:
    cited = {e["call_id"] for r in rows for e in r["evidence_json"] if e.get("call_id")}
    seen = {str(i) for i in calls_by_id(c, cited)}
    return [
        {
            **{
                k: r[k]
                for k in (
                    "id",
                    "deal_id",
                    "deal_title",
                    "kind",
                    "title",
                    "proposed_payload",
                    "status",
                    "source",
                    "delivery_status",
                    "delivery_error",
                    "decided_at",
                    "created_at",
                )
            },
            "evidence": [
                e for e in r["evidence_json"] if not e.get("call_id") or e["call_id"] in seen
            ],
            "delivering": r["claimed_at"] is not None,
            "editable": r["crm_suggestion_id"] is None,
            "writes_to_crm": r["crm_suggestion_id"] is not None,
        }
        for r in rows
    ]


def items(c: Ctx, status: Optional[str] = None, deal_id: Optional[UUID] = None) -> list[dict]:
    where, p = scope(c)
    if status:
        where += " AND r.status = :st"
        p["st"] = status
    if deal_id:
        where += " AND r.deal_id = :d"
        p["d"] = deal_id
    return _out(
        c,
        q(
            c.db,
            f"{_ITEM} AND {where} ORDER BY (r.status = 'pending') DESC, "
            "r.created_at DESC LIMIT 200",
            org=c.org_id,
            **p,
        ),
    )


def _item(c: Ctx, item_id: UUID, lock: bool = False) -> dict:
    where, p = scope(c)
    row = one(
        c.db,
        f"{_ITEM} AND r.id = :id AND {where}" + (" FOR UPDATE OF r" if lock else ""),
        org=c.org_id,
        id=item_id,
        **p,
    )
    if not row:
        raise LookupError("Review item not found")
    return row


def list_items(auth, status: Optional[str] = None) -> list[dict]:
    with get_db_session() as db:
        return items(context(db, auth), status)


def create_item(auth, body: s.ReviewCreate) -> dict:
    with get_db_session() as db:
        c = context(db, auth)
        d = deal(c, body.deal_id)
        iid = enqueue(c, d, body.kind, body.title, body.proposed_payload, [], "manual")
        if not iid:
            raise ValueError("A similar proposal is already waiting for review")
        return _out(c, [_item(c, iid)])[0]


def _open(r: dict) -> None:
    if r["status"] != "pending":
        raise ValueError(f"This item was already {r['status']}")
    if r["claimed_at"]:
        raise ValueError("This item is being delivered")


def reject(auth, item_id: UUID) -> dict:
    with get_db_session() as db:
        c = context(db, auth)
        r = _item(c, item_id, lock=True)
        _open(r)
        if not r["crm_suggestion_id"]:
            run(
                db,
                """UPDATE review_queue_items SET status = 'rejected', decided_by = :u,
                           decided_at = now(), updated_at = now() WHERE id = :id""",
                u=c.user_id,
                id=item_id,
            )
            audit(
                c,
                "review.rejected",
                f"Rejected a {r['kind'].replace('_', ' ')} proposal",
                r["owner_id"],
            )
            return _out(c, [_item(c, item_id)])[0]
    crm_bridge.decide(auth, r["crm_suggestion_id"], False)
    return _get(auth, item_id)


def _get(auth, item_id: UUID) -> dict:
    with get_db_session() as db:
        c = context(db, auth)
        return _out(c, [_item(c, item_id)])[0]


def _apply(c: Ctx, d: dict, kind: str, p: dict) -> None:
    if kind == "forecast":
        run(
            c.db,
            """UPDATE deals SET forecast_category = :f,
                         probability = coalesce(CAST(:p AS int), probability), updated_at = now()
                     WHERE id = :id""",
            f=p["forecast_category"],
            p=p["probability"],
            id=d["id"],
        )
        return
    extra = {}
    for f in p["fields"]:
        col = {"next_steps": "next_step", "close_date": "close_date", "value": "value"}.get(
            f["field"]
        )
        if col:
            cast = {"close_date": "date", "value": "numeric"}.get(col, "varchar")
            run(
                c.db,
                f"UPDATE deals SET {col} = CAST(:v AS {cast}) WHERE id = :id",
                v=f["value"],
                id=d["id"],
            )
        else:
            extra[f["field"]] = f["value"]
    run(
        c.db,
        """UPDATE deals SET custom_fields = (CASE WHEN jsonb_typeof(custom_fields) = 'object'
                     THEN custom_fields ELSE '{}'::jsonb END) || CAST(:x AS jsonb),
                 updated_at = now() WHERE id = :id""",
        x=js(extra),
        id=d["id"],
    )


def send_email(item_id: UUID, p: dict, reply_to: str) -> None:
    body = {"from": settings.EMAIL_FROM, "to": p["to"], "subject": p["subject"], "text": p["body"]}
    if reply_to:
        body["reply_to"] = reply_to
    res = httpx.post(
        "https://api.resend.com/emails",
        json=body,
        timeout=20,
        headers={
            "Authorization": f"Bearer {settings.RESEND_API_KEY}",
            "Idempotency-Key": f"review-{item_id}",
        },
    )
    res.raise_for_status()


def _finish(c: Ctx, r: dict, p: dict, delivery: str) -> None:
    run(
        c.db,
        """UPDATE review_queue_items SET status = 'approved', claimed_at = NULL,
                     proposed_payload = CAST(:p AS jsonb), delivery_status = :ds,
                     delivery_error = NULL, decided_by = :u, decided_at = now(), updated_at = now()
                 WHERE id = :id""",
        p=js(p),
        ds=delivery,
        u=c.user_id,
        id=r["id"],
    )
    audit(
        c,
        "review.approved",
        f"Approved a {r['kind'].replace('_', ' ')} proposal ({delivery})",
        r["owner_id"],
    )


def approve(auth, item_id: UUID, body: s.ApproveIn) -> dict:
    with get_db_session() as db:
        c = context(db, auth)
        r = _item(c, item_id, lock=True)
        # A claim left by a crashed worker can be retried; Resend dedupes on the item id.
        if (
            r["claimed_at"]
            and r["crm_suggestion_id"]
            and run(
                db,
                "UPDATE crm_update_suggestions SET status = 'failed', updated_at = now() "
                "WHERE id = :id AND status = 'applying' AND updated_at < now() - interval '5 minutes'",
                id=r["crm_suggestion_id"],
            )
        ):
            r["claimed_at"] = None
        if (
            r["claimed_at"]
            and not r["crm_suggestion_id"]
            and run(
                db,
                "UPDATE review_queue_items SET claimed_at = NULL WHERE id = :id "
                "AND claimed_at < now() - interval '5 minutes'",
                id=item_id,
            )
        ):
            r["claimed_at"] = None
        _open(r)
        if r["crm_suggestion_id"]:
            if body.proposed_payload is not None:
                raise ValueError("CRM auto-fill proposals can't be edited here")
        else:
            d = deal(c, r["deal_id"], lock=True)
            p = _checked(c, d, r["kind"], body.proposed_payload or r["proposed_payload"])
            if r["kind"] != "email":
                _apply(c, d, r["kind"], p)
                _finish(c, r, p, "applied")
                return _out(c, [_item(c, item_id)])[0]
            if not email_enabled():
                _finish(c, r, p, "manual")  # the rep sends it from their own mailbox
                return _out(c, [_item(c, item_id)])[0]
            sent = one(
                db,
                """SELECT count(*) AS n FROM review_queue_items WHERE org_id = :org
                AND decided_by = :u AND delivery_status = 'sent'
                AND decided_at > now() - interval '1 day'""",
                org=c.org_id,
                u=c.user_id,
            )["n"]
            if sent >= EMAILS_PER_DAY:
                raise ValueError("You've reached today's limit for sending approved emails")
            run(
                db,
                "UPDATE review_queue_items SET claimed_at = now(), updated_at = now(), "
                "proposed_payload = CAST(:p AS jsonb) WHERE id = :id",
                p=js(p),
                id=item_id,
            )

    if r["crm_suggestion_id"]:
        crm_bridge.decide(auth, r["crm_suggestion_id"], True)
        return _get(auth, item_id)

    try:
        send_email(item_id, p, auth.email)
    except Exception as e:
        logger.warning("review email %s failed: %s", item_id, type(e).__name__)
        with get_db_session() as db:
            run(
                db,
                """UPDATE review_queue_items SET claimed_at = NULL, delivery_status = 'failed',
                           delivery_error = 'The email provider did not accept this message.',
                           updated_at = now() WHERE id = :id""",
                id=item_id,
            )
        raise ValueError("The email couldn't be sent. It's still in your queue.") from e
    with get_db_session() as db:
        c = context(db, auth)
        _finish(c, r, p, "sent")
        log_touch(
            db,
            c.org_id,
            r["deal_id"],
            kind="email",
            source="review_queue",
            subject=p["subject"],
            body=p["body"],
            external_id=item_id,
        )
        return _out(c, [_item(c, item_id)])[0]
