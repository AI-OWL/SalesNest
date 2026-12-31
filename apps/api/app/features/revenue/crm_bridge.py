"""CRM write-back for synced deals. Changes wait in the review queue unless an admin chose auto-sync."""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from app.core.database import get_db_session
from app.features.admin_portal.service import Ctx, js, one, run
from app.features.integrations import core
from app.features.integrations.adapters import CrmAdapter, adapter
from app.features.integrations.schemas import CRM_FIELDS


def mapping(row: dict) -> dict:
    return row["config_json"].get("field_mapping") or adapter(row["provider"]).default_mapping


def stage(c: Ctx, d: dict, fields: list[dict], evidence: list) -> Optional[UUID]:
    row = core.row_for(c.db, c.org_id, d["provider"])
    if not row or not isinstance(adapter(d["provider"]), CrmAdapter):
        raise ValueError("Reconnect your CRM before proposing changes to this deal")
    targets = mapping(row)
    proof = evidence[0] if evidence else {}
    out = []
    for f in fields:
        if f["field"] not in targets:
            label = CRM_FIELDS.get(f["field"], f["field"].replace("_", " "))
            raise ValueError(f"{label} isn't mapped to a CRM field in integration settings")
        out.append(
            {
                "field": f["field"],
                "crm_field": targets[f["field"]],
                "value": f["value"],
                "evidence": proof.get("quote") or "",
            }
        )
    if one(
        c.db,
        """SELECT 1 AS x FROM crm_update_suggestions s, jsonb_array_elements(s.fields) f
                    WHERE s.deal_id = :d AND (s.status IN ('pending', 'applying', 'failed')
                        OR (f->>'evidence' <> '' AND f->>'evidence' = :q))
                      AND f->>'field' = ANY(CAST(:f AS text[])) LIMIT 1""",
        d=d["id"],
        q=proof.get("quote") or "",
        f=[f["field"] for f in out],
    ):
        return None
    sid = one(
        c.db,
        """INSERT INTO crm_update_suggestions (org_id, rep_id, integration_id, deal_id,
                           real_call_id, fields)
                       VALUES (:org, :r, :i, :d, CAST(:call AS uuid), CAST(:f AS jsonb))
                       ON CONFLICT DO NOTHING RETURNING id""",
        org=c.org_id,
        r=d["owner_id"] or c.user_id,
        i=row["id"],
        d=d["id"],
        call=proof.get("call_id"),
        f=js(out),
    )
    if not sid:
        return None
    # The trg_revenue_mirror_suggestion trigger created the queue item.
    return one(c.db, "SELECT id FROM review_queue_items WHERE crm_suggestion_id = :s", s=sid["id"])[
        "id"
    ]


def _set(db, sid, status, user, error=None):
    run(
        db,
        """UPDATE crm_update_suggestions SET status = CAST(:s AS varchar), error_message = :e,
                   reviewed_by = :u, reviewed_at = now(), updated_at = now(),
                   applied_at = CASE WHEN :s = 'applied' THEN now() END WHERE id = :id""",
        s=status,
        e=error,
        u=user,
        id=sid,
    )


def decide(auth, sid: UUID, approve: bool, auto: bool = False) -> None:
    """Caller has already checked that this user may review the item."""
    with get_db_session() as db:
        s = one(
            db,
            """SELECT s.*, d.external_id FROM crm_update_suggestions s
                       JOIN deals d ON d.id = s.deal_id
                       WHERE s.id = :id AND s.org_id = :org FOR UPDATE OF s""",
            id=sid,
            org=auth.org_id,
        )
        if not s or s["status"] not in ("pending", "failed"):
            raise ValueError("This item was already handled")
        res = f"crm_update:{sid}"
        by, actor = (None, "system:auto-sync") if auto else (auth.user_id, auth.email)
        if not approve:
            _set(db, sid, "rejected", auth.user_id)
            core.log(
                db,
                auth.org_id,
                auth.user_id,
                auth.email,
                "crm.writeback.rejected",
                res,
                "Rejected a CRM update",
                s["rep_id"],
            )
            return
        row = one(
            db, f"SELECT * FROM integrations WHERE id = :i AND {core.LIVE}", i=s["integration_id"]
        )
        if not row:
            raise ValueError("Reconnect your CRM to apply this update")
        targets = mapping(row)
        if any(targets.get(f["field"]) != f["crm_field"] for f in s["fields"]):
            raise ValueError("The CRM field mapping changed. Reject this and propose it again.")
        _set(db, sid, "applying", by)

    a = adapter(row["provider"])
    values: dict = {}
    for f in s["fields"]:  # two fields may share one CRM target
        k = f["crm_field"]
        values[k] = f"{values[k]}\n{f['value']}" if k in values else f["value"]
    try:
        core.call(a, core.with_creds(row, lambda cr: a.write_back(cr, s["external_id"], values)))
    except Exception as e:
        why = core.explain(a.name, e)
        with get_db_session() as db:
            _set(db, sid, "failed", by, why)
            core.log(
                db,
                auth.org_id,
                auth.user_id,
                actor,
                "crm.writeback.failed",
                res,
                f"CRM update failed: {why}",
                s["rep_id"],
                fields=list(values),
            )
        raise ValueError(why) from e
    local = {f["field"]: f["value"] for f in s["fields"]}
    nxt = local.pop("next_steps", None)
    with get_db_session() as db:
        _set(db, sid, "applied", by)
        run(
            db,
            """UPDATE deals SET next_step = coalesce(CAST(:n AS varchar), next_step),
                       custom_fields = (CASE WHEN jsonb_typeof(custom_fields) = 'object'
                           THEN custom_fields ELSE '{}'::jsonb END) || CAST(:x AS jsonb),
                       updated_at = now() WHERE id = :id""",
            n=nxt[:500] if nxt else None,
            x=js(local),
            id=s["deal_id"],
        )
        core.log(
            db,
            auth.org_id,
            auth.user_id,
            actor,
            "crm.writeback.applied",
            res,
            f"Updated {', '.join(values)} in {a.name}",
            s["rep_id"],
            fields=list(values),
            provider=a.provider,
            deal_id=str(s["deal_id"]),
            external_id=s["external_id"],
            changes=core.scrub(values),
        )
