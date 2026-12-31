"""Connect, configure, sync, and disconnect providers; receive their webhooks."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import logging
import secrets
from dataclasses import asdict
from datetime import timedelta
from typing import Optional
from uuid import UUID, uuid4

from app.core.config import settings
from app.core.database import get_db_session
from app.features.admin_portal import service as portal
from app.features.admin_portal.service import Ctx, js, now_utc, one, q, run
from app.features.integrations import core
from app.features.integrations import knowledge as kb
from app.features.integrations import schemas as s
from app.features.integrations import workflows
from app.features.integrations.adapters import ADAPTERS, CrmAdapter, adapter
from app.features.integrations.adapters.base import (
    Call,
    Event,
    SyncResult,
    WebhookRejected,
    platform_of,
    when,
)

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 3
DEFAULTS = {
    "crm": {"approval_mode": "review"},
    "calendar": {"briefs_enabled": True},
    "messaging": {"brief_delivery": "dm"},
    "recorder": {"auto_drills": True, "min_duration_seconds": 0},
    "api": {"auto_drills": True, "min_duration_seconds": 0},
    "knowledge": {"documents": []},
}


RETURN_TO = (
    "/app/integrations",
    "/admin/settings/connections",
    "/admin/settings/integrations",
    "/settings/integrations",
    "/admin/knowledge",
)


def redirect_uri(provider: str) -> str:
    # GET /callback hands the browser to a signed-in page, so a grant only completes for
    # whoever began it.
    return f"{core.api_url()}/api/integrations/{provider}/callback"


def hook_url(a, iid=None) -> str:
    base = f"{core.api_url()}/api/webhooks/{a.provider}"
    return base if a.webhook == "app" else f"{base}?hook={iid}"


def _may_manage(c: Ctx, a) -> bool:
    return a.auth_scope == "personal_oauth" or (core.is_staff(c) and c.sees_all)


def _manage(c: Ctx, a) -> None:
    if a.auth_scope != "personal_oauth":
        core.require_manager(c)


def _live(c: Ctx, provider: str) -> tuple:
    a = adapter(provider)
    _manage(c, a)
    row = core.row_for(c.db, c.org_id, provider, c.user_id)
    if not row:
        raise LookupError(f"{a.name} isn't connected")
    return a, row


def _arr(values) -> str:
    return js(list(values))


def _config(a, row: dict) -> dict:
    cfg = {**DEFAULTS.get(a.category, {}), **row["config_json"]}
    if isinstance(a, CrmAdapter):
        cfg.setdefault("field_mapping", a.default_mapping)
    return {k: v for k, v in cfg.items() if k in s.CONFIG_KEYS[a.category]}


def _out(c: Ctx, a, row: Optional[dict]) -> dict:
    manage = _may_manage(c, a)
    out = {
        "provider": a.provider,
        "name": a.name,
        "category": a.category,
        "description": a.description,
        "auth_scope": a.auth_scope,
        "can_manage": manage,
        "oauth_ready": a.oauth_ready(),
        "key_ready": bool(a.key_fields) or not a.client,
        "connect_fields": [asdict(f) for f in a.connect_fields],
        "key_fields": [asdict(f) for f in a.key_fields],
        "key_help": a.key_help,
        "options_label": a.options_label,
        "syncs": a.syncs,
        "status": row["status"] if row else "disconnected",
        "last_synced_at": row["last_synced_at"] if row else None,
        "error_message": row["error_message"] if row and manage else None,
    }
    if row and manage:
        cfg = row["config_json"]
        out.update(
            id=row["id"],
            account=cfg.get("account"),
            last_count=cfg.get("last_count"),
            config=_config(a, row),
            webhook_mode=a.webhook,
            webhook_help=a.webhook_help,
            webhook_url=hook_url(a, row["id"]) if a.webhook else None,
            webhook_active=(
                bool(a.app_secret())
                if a.webhook == "app"
                else bool(row["encrypted_webhook_secret"])
            ),
        )
    return out


def catalog(auth) -> dict:
    with get_db_session() as db:
        c = core.context(db, auth)
        rows = {
            r["provider"]: r
            for r in q(
                db,
                f"SELECT * FROM integrations WHERE org_id = :org AND {core.LIVE} "
                "AND (user_id IS NULL OR user_id = :u)",
                org=c.org_id,
                u=c.user_id,
            )
        }
        return {
            "integrations": [_out(c, a, rows.get(p)) for p, a in ADAPTERS.items()],
            "crm_fields": [{"id": k, "label": v} for k, v in s.CRM_FIELDS.items()],
            "scorecards": [{"id": k.id, "label": k.name} for k in portal._cards(c) if k.is_active],
        }


def _get(auth, provider: str) -> dict:
    with get_db_session() as db:
        c = core.context(db, auth)
        return _out(c, adapter(provider), core.row_for(db, c.org_id, provider, c.user_id))


# --- connect ---


def connect(auth, provider: str, body: s.ConnectIn, return_to: str = "") -> dict:
    a = adapter(provider)
    with get_db_session() as db:
        _manage(core.context(db, auth), a)
    core._fernet()
    if body.use_key or not a.client:
        missing = [f.label for f in a.key_fields if f.required and not body.fields.get(f.key)]
        if missing:
            raise ValueError(f"Enter {', '.join(missing)}")
        given = {f.key: body.fields.get(f.key, "") for f in a.key_fields}
        return _save(auth, a, core.call(a, a.from_key(given)))

    extra = a.prepare(body.fields)
    state, verifier = secrets.token_urlsafe(32), secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=")
    url = a.get_auth_url(state, redirect_uri(provider), challenge.decode(), extra)
    back = (
        return_to
        if return_to in RETURN_TO
        else ("/admin/knowledge" if return_to == "knowledge" else "/app/integrations")
    )
    with get_db_session() as db:
        run(db, "DELETE FROM integration_oauth_states WHERE expires_at < now()")
        run(
            db,
            """INSERT INTO integration_oauth_states (state_hash, org_id, user_id, provider,
                       sealed, return_to, expires_at) VALUES (:h, :org, :u, :p, :s, :r, :x)""",
            h=core.sha(state),
            org=auth.org_id,
            u=auth.user_id,
            p=provider,
            s=core.seal({"verifier": verifier, "extra": extra}),
            r=back,
            x=now_utc() + timedelta(seconds=settings.WORKSPACE_OAUTH_STATE_TTL_SECONDS),
        )
    return {"auth_url": url}


def pending(provider: str, state: str) -> bool:
    adapter(provider)
    with get_db_session() as db:
        return bool(
            one(
                db,
                "SELECT 1 AS x FROM integration_oauth_states WHERE state_hash = :h "
                "AND provider = :p AND expires_at > now()",
                h=core.sha(state),
                p=provider,
            )
        )


def complete(auth, provider: str, code: str, state: str) -> dict:
    a = adapter(provider)
    with get_db_session() as db:
        c = core.context(db, auth)
        _manage(c, a)
        st = one(
            db,
            """DELETE FROM integration_oauth_states WHERE state_hash = :h AND org_id = :org
                        AND user_id = :u AND provider = :p AND expires_at > now() RETURNING *""",
            h=core.sha(state),
            org=c.org_id,
            u=c.user_id,
            p=provider,
        )
    saved = core.unseal(st["sealed"]) if st else None
    if not saved:
        raise ValueError("That sign-in expired or was started by someone else. Try again.")
    creds = core.call(
        a, a.exchange_code(code, redirect_uri(provider), saved["verifier"], saved["extra"])
    )
    return {**_save(auth, a, creds), "return_to": st["return_to"]}


def _save(auth, a, creds) -> dict:
    personal = a.auth_scope == "personal_oauth"
    with get_db_session() as db:
        old = one(
            db,
            "SELECT id FROM integrations WHERE org_id = :org AND provider = :p "
            "AND user_id IS NOT DISTINCT FROM CAST(:u AS uuid)",
            org=auth.org_id,
            p=a.provider,
            u=str(auth.user_id) if personal else None,
        )
    iid = old["id"] if old else uuid4()
    secret = "sn_whk_" + secrets.token_urlsafe(32) if a.webhook in ("hook", "push") else None
    try:
        creds = core.call(a, a.after_connect(creds, hook_url(a, iid), secret or ""))
    except ValueError as e:
        logger.info("%s push subscription skipped: %s", a.provider, e)
    if a.webhook == "push":
        secret = creds.extra.pop("hook_token", None) or (
            secret if creds.extra.get("watch") else None
        )
    if a.provider in core.LEGACY_CRM:
        from app.workspace.connectors.crm._credentials import connector_to_crm

        # core._load prefers the older CRM connection, so keep the two in step.
        core.call(
            a, core._crm().update_credentials(auth.org_id, a.provider, connector_to_crm(creds))
        )
    target = (
        "(org_id, provider, user_id) WHERE auth_scope = 'personal_oauth'"
        if personal
        else "(org_id, provider) WHERE auth_scope = 'workspace'"
    )
    with get_db_session() as db:
        c = core.context(db, auth)
        _manage(c, a)
        iid = one(
            db,
            f"""INSERT INTO integrations AS i (id, org_id, provider, auth_scope, user_id,
                connected_by, status, encrypted_credentials, encrypted_webhook_secret,
                external_account_id, config_json)
            VALUES (:id, :org, :p, :scope, CAST(:who AS uuid), :u, 'connected', :cr, :ws, :acct,
                CAST(:cfg AS jsonb))
            ON CONFLICT {target} DO UPDATE SET connected_by = EXCLUDED.connected_by,
                status = 'connected', encrypted_credentials = EXCLUDED.encrypted_credentials,
                encrypted_webhook_secret = EXCLUDED.encrypted_webhook_secret,
                external_account_id = EXCLUDED.external_account_id, error_message = NULL,
                config_json = (i.config_json - 'cursor' - 'versions') || EXCLUDED.config_json,
                last_synced_at = NULL, updated_at = now() RETURNING id""",
            id=iid,
            org=c.org_id,
            p=a.provider,
            scope=a.auth_scope,
            who=str(c.user_id) if personal else None,
            u=c.user_id,
            cr=core.seal(creds),
            ws=core.seal(secret) if secret else None,
            acct=str(creds.extra["account_id"]) if creds.extra.get("account_id") else None,
            cfg=js({"account": creds.extra.get("account")}),
        )["id"]
        core.log(
            db,
            c.org_id,
            c.user_id,
            auth.email,
            "integration.connected",
            f"integration:{a.provider}",
            f"Connected {a.name}",
        )
    if a.syncs:
        core.background(sync, iid)
    return {
        "integration": _get(auth, a.provider),
        "webhook_secret": secret if a.webhook == "hook" else None,
    }


def rotate_secret(auth, provider: str) -> dict:
    secret = "sn_whk_" + secrets.token_urlsafe(32)
    with get_db_session() as db:
        c = core.context(db, auth)
        a, row = _live(c, provider)
        if a.webhook != "hook":
            raise ValueError(f"{a.name} doesn't use a secret you manage")
        run(
            db,
            "UPDATE integrations SET encrypted_webhook_secret = :s, updated_at = now() "
            "WHERE id = :id",
            s=core.seal(secret),
            id=row["id"],
        )
        core.log(
            db,
            c.org_id,
            c.user_id,
            auth.email,
            "integration.secret_rotated",
            f"integration:{provider}",
            f"Rotated the {a.name} webhook secret",
        )
    return {"webhook_secret": secret}


def _drop(db, row: dict) -> None:
    run(
        db,
        """UPDATE integrations SET status = 'disconnected', encrypted_credentials = NULL,
                   encrypted_webhook_secret = NULL, external_account_id = NULL,
                   error_message = NULL, config_json = '{}', updated_at = now() WHERE id = :id""",
        id=row["id"],
    )
    run(db, "DELETE FROM integration_documents WHERE integration_id = :id", id=row["id"])
    if adapter(row["provider"]).category == "knowledge":
        kb.forget(db, row)
    run(
        db,
        "DELETE FROM external_meetings WHERE integration_id = :id AND start_time > now()",
        id=row["id"],
    )


def disconnect(auth, provider: str) -> None:
    with get_db_session() as db:
        c = core.context(db, auth)
        a, row = _live(c, provider)
        # Revoking a Google grant would also cut this member's other Google connections.
        shared = a.client == "GOOGLE" and any(
            core.row_for(db, c.org_id, o.provider, c.user_id)
            for o in ADAPTERS.values()
            if o is not a and o.client == "GOOGLE"
        )

    async def revoke():
        creds, legacy = await core._load(row)
        if not legacy and not shared:
            await a.disconnect(creds)

    try:
        asyncio.run(asyncio.wait_for(revoke(), 15))
    except Exception as e:
        logger.info("%s revoke failed: %s", provider, type(e).__name__)
    with get_db_session() as db:
        _drop(db, row)
        core.log(
            db,
            auth.org_id,
            auth.user_id,
            auth.email,
            "integration.disconnected",
            f"integration:{provider}",
            f"Disconnected {a.name}",
        )


# --- configure ---


def options(auth, provider: str, query: str = "") -> list[dict]:
    with get_db_session() as db:
        a, row = _live(core.context(db, auth), provider)
    return core.call(a, core.with_creds(row, lambda cr: a.options(cr, query)))


def configure(auth, provider: str, body: s.ConfigUpdate) -> dict:
    patch = {
        k: v
        for k, v in body.model_dump(mode="json", exclude_unset=True).items()
        if v is not None or k in s.CLEARABLE
    }
    with get_db_session() as db:
        c = core.context(db, auth)
        a, row = _live(c, provider)
        if set(patch) - s.CONFIG_KEYS[a.category]:
            raise ValueError(f"Those settings don't apply to {a.name}")
        if patch.get("scorecard_id"):
            portal._card(c, body.scorecard_id)
        if any(d.sharing == "workspace" for d in body.documents or []) and not _full(c):
            raise PermissionError("Only admins can share documents with the whole workspace")
    if patch.get("field_mapping"):
        valid = {o["id"] for o in options(auth, provider)} | set(a.default_mapping.values())
        bad = set(patch["field_mapping"].values()) - valid
        if bad:
            raise ValueError(f"{a.name} has no editable text field named {sorted(bad)[0]}")
    with get_db_session() as db:
        core.merge_config(db, row["id"], patch)
        if "documents" in patch:
            picks = {d["id"]: d["sharing"] for d in patch["documents"]}
            # Narrowing access applies before the next sync.
            kb.forget(db, row, keep=set(picks))
            kb.restrict(db, row, {k: {"sharing": v} for k, v in picks.items()})
        core.log(
            db,
            auth.org_id,
            auth.user_id,
            auth.email,
            "integration.configured",
            f"integration:{provider}",
            f"Updated {a.name} settings",
            changed=sorted(patch),
            **({"approval_mode": patch["approval_mode"]} if "approval_mode" in patch else {}),
        )
    if {"documents", "calendars"} & set(patch):
        core.background(sync, row["id"])
    return _get(auth, provider)


def _full(c: Ctx) -> bool:
    return core.is_staff(c) and c.sees_all


def sync_now(auth, provider: str, background: bool = False) -> dict:
    with get_db_session() as db:
        a, row = _live(core.context(db, auth), provider)
    if not a.syncs:
        raise ValueError(f"{a.name} only receives webhooks")
    claimed = _claim(row["id"])
    if not claimed:
        raise ValueError(f"{a.name} is already syncing")
    (core.background if background else lambda fn, x: fn(x))(_run_sync, claimed)
    return _get(auth, provider)


def webhook_health(auth, provider: str) -> dict:
    with get_db_session() as db:
        _, row = _live(core.context(db, auth), provider)
        return one(
            db,
            """SELECT count(*) AS total,
            count(*) FILTER (WHERE status = 'processed') AS processed,
            count(*) FILTER (WHERE status = 'failed') AS failed,
            count(*) FILTER (WHERE status IN ('received', 'processing')) AS pending
            FROM integration_webhook_events WHERE integration_id = :i
              AND received_at > now() - interval '24 hours'""",
            i=row["id"],
        )


def retry(auth, provider: str, event_id: UUID) -> None:
    with get_db_session() as db:
        _, row = _live(core.context(db, auth), provider)
        if not run(
            db,
            """UPDATE integration_webhook_events SET status = 'received', attempts = 0,
                error_message = NULL, processed_at = NULL
                WHERE id = :e AND integration_id = :i AND status = 'failed'""",
            e=event_id,
            i=row["id"],
        ):
            raise LookupError("No failed event with that id")
    core.background(process, event_id)


def documents(auth) -> list[dict]:
    with get_db_session() as db:
        return kb.listing(core.context(db, auth))


def events(auth, provider: str) -> list[dict]:
    with get_db_session() as db:
        _, row = _live(core.context(db, auth), provider)
        return q(
            db,
            """SELECT id, event_type, status, error_message, received_at, processed_at
                        FROM integration_webhook_events WHERE integration_id = :i
                        ORDER BY received_at DESC LIMIT 20""",
            i=row["id"],
        )


# --- sync ---


def _claim(iid) -> Optional[dict]:
    with get_db_session() as db:
        return one(
            db,
            """UPDATE integrations SET status = 'syncing', updated_at = now()
            WHERE id = :id AND (status IN ('connected', 'error')
                OR (status = 'syncing' AND updated_at < now() - interval '10 minutes'))
            RETURNING *""",
            id=iid,
        )


def sync(iid) -> bool:
    row = _claim(iid)
    if row:
        _run_sync(row)
    return bool(row)


def _run_sync(row: dict) -> None:
    iid = row["id"]
    a, cfg = adapter(row["provider"]), row["config_json"]
    try:
        res = core.call(
            a,
            core.with_creds(row, lambda cr: a.sync_records(cr, cfg, cfg.get("cursor"))),
            timeout=120,
        )
        count = store(row, res)
        patch = {"cursor": res.cursor, "last_count": count, **res.data}
        if a.category == "knowledge":
            patch["versions"] = kb.store(row, res.docs)
        state, err = "connected", None
    except Exception as e:
        if type(e) is not ValueError:
            logger.exception("%s sync failed", a.provider)
        patch, state, err = {}, "error", core.explain(a.name, e)[:500]
    with get_db_session() as db:
        run(
            db,
            """UPDATE integrations SET status = :s, error_message = :e, last_synced_at = now(),
                       config_json = config_json || CAST(:p AS jsonb), updated_at = now()
                   WHERE id = :id AND status = 'syncing'""",
            s=state,
            e=err,
            p=js(patch),
            id=iid,
        )
        now = one(
            db,
            "SELECT config_json FROM integrations WHERE id = :id AND status = 'connected'",
            id=iid,
        )
    # A selection saved mid-sync couldn't start its own run.
    if now and any(now["config_json"].get(k) != cfg.get(k) for k in ("documents", "calendars")):
        core.background(sync, iid)


def store(row: dict, res: SyncResult) -> int:
    a = adapter(row["provider"])
    with get_db_session() as db:
        if not one(
            db,
            f"SELECT 1 AS x FROM integrations WHERE id = :id AND {core.LIVE} FOR SHARE",
            id=row["id"],
        ):
            return 0  # disconnected mid-sync
        people = core.people(db, row["org_id"])
        _deals(db, row, a, res.deals, people)
        if res.deals:
            _rematch(db, row["org_id"], people)
        if a.category == "calendar":
            _meetings(db, row, res, people)
        made = [i for call in res.calls if (i := _ingest(db, row, a, call, people))]
    if made and settings.OPENAI_API_KEY and settings.INTEGRATIONS_NATIVE_QA_ENABLED:
        core.background(score_calls, made)
    if res.count is not None:
        return res.count
    return (
        len(made)
        if a.category in ("recorder", "api")
        else len(res.deals) + len(res.meetings) + len([d for d in res.docs if not d.gone])
    )


def _text(v, n: int) -> Optional[str]:
    return (str(v).replace("\x00", "").strip()[:n] or None) if v else None


def _deals(db, row, a, deals, people) -> None:
    if not deals:
        return
    by = row["connected_by"] or next(iter(people.values()), None)
    if not by:
        return
    base = dict(org=row["org_id"], p=a.provider, by=by)
    pipe = one(
        db,
        """INSERT INTO pipelines (user_id, org_id, provider, name) VALUES (:by, :org, :p, :n)
        ON CONFLICT (org_id, provider) WHERE provider IS NOT NULL
        DO UPDATE SET provider = EXCLUDED.provider RETURNING id""",
        n=a.name,
        **base,
    )["id"]
    stages: dict = {}
    for d in deals:
        name = _text(d.stage, 120) or d.status.title()
        if name not in stages:
            stages[name] = one(
                db,
                """INSERT INTO pipeline_stages (pipeline_id, name, is_won, is_lost)
                VALUES (:p, :n, :w, :l) ON CONFLICT (pipeline_id, name)
                DO UPDATE SET name = EXCLUDED.name RETURNING id""",
                p=pipe,
                n=name,
                w=d.status == "won",
                l=d.status == "lost",
            )["id"]
        owner = people.get(d.owner_email or "")
        close = when(d.close_date)
        contact = None
        for e in d.emails[:25]:
            k = one(
                db,
                """INSERT INTO contacts (user_id, org_id, provider, email, company, owner_id)
                VALUES (:by, :org, :p, :e, :co, CAST(:o AS uuid))
                ON CONFLICT (org_id, provider, email) WHERE provider IS NOT NULL
                DO UPDATE SET updated_at = now() RETURNING id""",
                e=e,
                co=_text(d.company, 200),
                o=str(owner) if owner else None,
                **base,
            )
            contact = contact or k["id"]
        run(
            db,
            """INSERT INTO deals AS x (org_id, user_id, owner_id, provider, external_id,
                pipeline_id, stage_id, title, value, close_date, status, company_name,
                contact_emails, contact_id, next_step, notes, external_updated_at)
            VALUES (:org, :by, CAST(:o AS uuid), :p, :ext, :pipe, :st, :t, :v, CAST(:cd AS date),
                :status, :co, ARRAY(SELECT jsonb_array_elements_text(CAST(:em AS jsonb))),
                CAST(:k AS uuid), :n, :notes, CAST(:at AS timestamptz))
            ON CONFLICT (org_id, provider, external_id) WHERE external_id IS NOT NULL DO UPDATE SET
                owner_id = coalesce(EXCLUDED.owner_id, x.owner_id), stage_id = EXCLUDED.stage_id,
                title = EXCLUDED.title, value = EXCLUDED.value, close_date = EXCLUDED.close_date,
                status = EXCLUDED.status, company_name = EXCLUDED.company_name,
                contact_emails = EXCLUDED.contact_emails, contact_id = EXCLUDED.contact_id,
                next_step = EXCLUDED.next_step, notes = EXCLUDED.notes,
                external_updated_at = EXCLUDED.external_updated_at, updated_at = now()""",
            o=str(owner) if owner else None,
            ext=d.external_id,
            pipe=pipe,
            st=stages[name],
            t=_text(d.title, 300) or "Deal",
            v=d.amount,
            cd=close.date().isoformat() if close else None,
            status=d.status,
            co=_text(d.company, 200),
            em=_arr(d.emails),
            k=str(contact) if contact else None,
            n=_text(d.next_step, 500),
            notes=_text(d.description, 10000),
            at=d.updated_at.isoformat() if d.updated_at else None,
            **base,
        )


def match_deal(db, org_id, rep_id, addresses, people, external_id=None) -> Optional[UUID]:
    """The rep's own deal sharing a contact. Ambiguous matches stay unmatched."""
    if external_id:
        hit = one(
            db,
            """SELECT id FROM deals WHERE org_id = :org AND owner_id = :r
                         AND deleted_at IS NULL AND (external_id = :e OR id::text = :e) LIMIT 1""",
            org=org_id,
            r=rep_id,
            e=external_id,
        )
        if hit:
            return hit["id"]
    outside = [e for e in addresses if e and e not in people]
    if not outside:
        return None
    hits = q(
        db,
        """WITH e AS (SELECT jsonb_array_elements_text(CAST(:e AS jsonb)) AS v)
        SELECT d.id FROM deals d WHERE d.org_id = :org AND d.owner_id = :r AND d.deleted_at IS NULL
          AND coalesce(d.status, 'open') = 'open'
          AND (d.contact_emails && ARRAY(SELECT v FROM e) OR EXISTS (
              SELECT 1 FROM deal_stakeholders k WHERE k.deal_id = d.id
                AND lower(k.email) IN (SELECT v FROM e))) LIMIT 2""",
        org=org_id,
        r=rep_id,
        e=_arr(outside),
    )
    return hits[0]["id"] if len(hits) == 1 else None


def _rematch(db, org_id, people) -> None:
    """Meetings synced before their deal arrived."""
    for m in q(
        db,
        """SELECT id, rep_id, attendees_json FROM external_meetings WHERE org_id = :org
                      AND matched_deal_id IS NULL AND start_time > now() LIMIT 200""",
        org=org_id,
    ):
        d = match_deal(
            db, org_id, m["rep_id"], [p.get("email") for p in m["attendees_json"]], people
        )
        if d:
            run(
                db,
                "UPDATE external_meetings SET matched_deal_id = :d, brief_json = NULL, "
                "updated_at = now() WHERE id = :id",
                d=d,
                id=m["id"],
            )


def _meetings(db, row, res: SyncResult, people) -> None:
    keep = []
    for m in res.meetings:
        if not any(p["email"] not in people for p in m.attendees):
            continue  # internal and solo events never leave the calendar
        key = f"{row['provider']}:{m.external_id}"
        keep.append(key)
        d = match_deal(db, row["org_id"], row["user_id"], [p["email"] for p in m.attendees], people)
        run(
            db,
            """INSERT INTO external_meetings AS x (org_id, rep_id, integration_id,
                external_event_id, title, meeting_url, platform, start_time, end_time,
                attendees_json, matched_deal_id)
            VALUES (:org, :r, :i, :k, :t, :u, :pl, :a, :b, CAST(:att AS jsonb), CAST(:d AS uuid))
            ON CONFLICT (org_id, rep_id, external_event_id) DO UPDATE SET title = EXCLUDED.title,
                meeting_url = EXCLUDED.meeting_url, platform = EXCLUDED.platform,
                start_time = EXCLUDED.start_time, end_time = EXCLUDED.end_time,
                attendees_json = EXCLUDED.attendees_json, matched_deal_id = EXCLUDED.matched_deal_id,
                brief_json = CASE WHEN x.matched_deal_id IS DISTINCT FROM EXCLUDED.matched_deal_id
                    THEN NULL ELSE x.brief_json END, updated_at = now()""",
            org=row["org_id"],
            r=row["user_id"],
            i=row["id"],
            k=key,
            t=_text(m.title, 500) or "(No title)",
            u=m.url,
            pl=platform_of(m.url),
            a=m.start,
            b=m.end,
            att=js(m.attendees),
            d=str(d) if d else None,
        )
    if res.full_window:
        run(
            db,
            """DELETE FROM external_meetings WHERE integration_id = :i AND start_time > now()
                   AND external_event_id <> ALL(ARRAY(SELECT jsonb_array_elements_text(
                       CAST(:k AS jsonb))))""",
            i=row["id"],
            k=_arr(keep),
        )


def documents_for(c: Ctx, question: str, limit: int = 3000, vec=None, shared_only=False) -> str:
    """Passages from connector documents this viewer is allowed to read."""
    return kb.lookup(c, question, vec, limit, shared_only)[0]


def knowledge(c: Ctx, question: str, vec=None, limit: int = 3000, shared_only=False) -> str:
    from app.features.admin_portal.knowledge import retrieve

    mine = documents_for(c, question, limit // 2, vec, shared_only)
    return "\n".join(x for x in (mine, retrieve(c, question, vec, limit=limit - len(mine))) if x)


# --- calls ---


def _ingest(db, row, a, call: Call, people) -> Optional[UUID]:
    cfg = row["config_json"]
    rep = row["user_id"] or people.get(call.rep_email or "")
    if not rep:
        if a.category == "api":
            raise ValueError("rep_email doesn't match anyone in this workspace")
        return None
    lines = [
        {**x, "speaker": x["speaker"].replace("\x00", "")} for x in call.lines[:5000] if x["text"]
    ]
    if not lines:
        if a.category == "api":
            raise ValueError("The call has no transcript")
        return None
    end = call.ended_at
    last = max((x.get("end_ms") or 0 for x in lines), default=0)
    if not end and last > 0:
        end = call.started_at + timedelta(milliseconds=min(last, 86400000))
    if end and (end - call.started_at).total_seconds() < (cfg.get("min_duration_seconds") or 0):
        return None
    key = "int:" + core.sha(f"{row['org_id']}:{a.provider}:{call.external_id}")
    analysis = {
        "rep_speaker_labels": [_text(x, 120) for x in call.rep_speakers if _text(x, 120)],
        "integration_id": str(row["id"]),
    }
    if _text(call.call_type, 60):
        analysis["call_type"] = _text(call.call_type, 60)
    made = one(
        db,
        """INSERT INTO unified_sessions (id, organization_id, sales_rep_id, client_name,
            channel, provider, state, raw_transcript, corrected_transcript, transcript_corrections,
            tactical_corrections, ai_analysis, meeting_url, external_meeting_id,
            gateway_session_key, started_at, ended_at, released_at, flagged_for_1on1,
            created_at, updated_at)
        VALUES (gen_random_uuid(), :org, :r, :t, :ch, :p, 'RELEASED_TO_ADMIN', CAST(:l AS jsonb),
            '[]', '[]', '[]', CAST(:a AS jsonb), :u, :ext, :k, :s, CAST(:e AS timestamptz), now(),
            false, now(), now())
        ON CONFLICT (gateway_session_key) WHERE gateway_session_key IS NOT NULL DO NOTHING
        RETURNING id""",
        org=row["org_id"],
        r=rep,
        t=_text(call.title, 255),
        ch="video" if a.channel == "meeting" else a.channel,
        p=a.provider,
        l=js(lines),
        a=js(analysis),
        u=call.url,
        ext=_text(call.external_id, 512),
        k=key,
        s=call.started_at,
        e=end.isoformat() if end else None,
    )
    if not made:
        return None
    met = one(
        db,
        """UPDATE external_meetings SET recording_status = 'completed', updated_at = now()
        WHERE id = (SELECT id FROM external_meetings WHERE org_id = :org AND rep_id = :r
            AND start_time BETWEEN :s - interval '20 minutes' AND :s + interval '20 minutes'
            ORDER BY (meeting_url = :u) DESC NULLS LAST LIMIT 1) RETURNING matched_deal_id""",
        org=row["org_id"],
        r=rep,
        s=call.started_at,
        u=call.url or "",
    )
    d = match_deal(db, row["org_id"], rep, call.emails, people, call.deal_external_id) or (
        met and met["matched_deal_id"]
    )
    if d:
        run(
            db,
            "UPDATE real_calls SET deal_id = :d, updated_at = now() WHERE id = :id",
            d=d,
            id=made["id"],
        )
    return made["id"]


def call_settings(db, call_id) -> Optional[dict]:
    """Settings of the integration that imported this call, or None for other calls."""
    r = one(
        db,
        """SELECT i.config_json FROM unified_sessions u
        LEFT JOIN integrations i ON i.id::text = u.ai_analysis::jsonb ->> 'integration_id'
            AND i.org_id = u.organization_id
        WHERE u.id = :id AND u.gateway_session_key LIKE 'int:%'""",
        id=call_id,
    )
    return None if r is None else {**DEFAULTS["recorder"], **(r["config_json"] or {})}


_LEGACY = {
    "discovery": "discovery",
    "listening": "talk_listen",
    "value": "pitch_clarity",
    "objection_handling": "objection_handling",
    "closing": "closing",
}


def publish_score(db, call_id, rubric: dict, r: dict) -> None:
    """Mirror an imported call's score where the rest of SalesNest reads call analysis."""
    ten = lambda v: max(v, 1) / 10  # noqa: E731  readers treat values up to 10 as a 0-10 scale
    coaching = {
        "overall_score": ten(r["score"]),
        "summary": r["summary"],
        "dimension_scores": [{"key": _LEGACY[k], "score": ten(v)} for k, v in r["skills"].items()],
        "key_moments": [
            {
                "type": "miss" if r["skills"][k] < rubric["pass_score"] else "win",
                "label": portal.SKILLS[k],
                "quote": e["quote"],
                "coaching_note": e["rationale"],
            }
            for k, e in r["evidence"].items()
            if e.get("quote")
        ],
        **(workflows.coaching_extras(r["qa"]) if r.get("qa") else {}),
    }
    run(
        db,
        """UPDATE unified_sessions SET ai_analysis = ai_analysis::jsonb || CAST(:a AS jsonb),
               updated_at = now() WHERE id = :id""",
        a=js({"rep_coaching": coaching}),
        id=call_id,
    )
    ev = [{"skill": k, **e} for k, e in r["evidence"].items()]
    run(
        db,
        """UPDATE call_scores SET scorecard_id = (SELECT id FROM scorecards WHERE id = CAST(:c AS uuid)),
               evidence = CAST(:e AS jsonb), criteria_scores = CAST(:k AS jsonb), qa_scored_at = now()
               WHERE id = :id""",
        c=rubric["id"],
        e=js(ev),
        k=js(r["criteria"]),
        id=call_id,
    )


def score_calls(call_ids) -> int:
    from . import scoring

    done = 0
    for cid in call_ids:
        with get_db_session() as db:
            r = one(db, "SELECT org_id, rep_id FROM real_calls WHERE id = :id", id=cid)
            auth = r and core.member(db, r["org_id"], r["rep_id"])
        if not auth:
            continue
        try:
            done += scoring.run_pipeline(auth, cid)
        except portal.AiUnavailable:
            break
        except (LookupError, PermissionError, ValueError):
            continue
    return done


# --- webhooks ---


def receive(
    provider: str, iid: Optional[UUID], headers, query, raw: bytes, qs: str = "", path: str = ""
):
    """Verify, then store once per event. Returns a handshake tuple or the number accepted."""
    a = ADAPTERS.get(provider)
    if not a or not a.webhook or (a.webhook == "app") != (iid is None):
        raise LookupError("Webhook not found")
    if shake := a.handshake(headers, query, raw):
        return shake
    # HubSpot signs the URL it called.
    url = f"{core.api_url()}{path or f'/api/webhooks/{provider}'}" + (f"?{qs}" if qs else "")
    if iid is None:
        evs = a.verify_webhook(headers, raw, a.app_secret(), url)
        fallback = a.account_of(headers, raw)
        groups: dict = {}
        for e in evs:
            groups.setdefault(str(e.payload.get("account_id") or fallback or ""), []).append(e)
        groups.pop("", None)
    else:
        with get_db_session() as db:
            row = one(
                db,
                f"SELECT * FROM integrations WHERE id = :id AND provider = :p AND {core.LIVE}",
                id=iid,
                p=provider,
            )
        secret = row and core.unseal(row["encrypted_webhook_secret"])
        if not secret:
            raise WebhookRejected("Invalid signature")
        evs = a.verify_webhook(headers, raw, secret, url)
    todo = []
    with get_db_session() as db:
        targets = (
            [(row, evs)]
            if iid
            else [
                (r, g)
                for acct, g in groups.items()
                for r in q(
                    db,
                    f"SELECT * FROM integrations WHERE provider = :p AND external_account_id = :a "
                    f"AND {core.LIVE}",
                    p=provider,
                    a=acct,
                )
            ]
        )
        for r, g in targets:
            for e in g:
                key = f"{r['id']}:{e.id}" if r["user_id"] else e.id
                key = key.replace("\x00", "")
                got = one(
                    db,
                    """INSERT INTO integration_webhook_events (org_id, integration_id,
                        provider, external_event_id, event_type, payload_json)
                    VALUES (:org, :i, :p, :k, :t, CAST(:b AS jsonb))
                    ON CONFLICT (org_id, provider, external_event_id) DO NOTHING RETURNING id""",
                    org=r["org_id"],
                    i=r["id"],
                    p=provider,
                    k=key if len(key) <= 300 else core.sha(key),
                    t=_text(e.type, 120) or "event",
                    b=js(e.payload).replace("\\u0000", ""),
                )
                if got:
                    todo.append(got["id"])
    for i in todo:
        core.background(process, i)
    return len(todo)


def process(event_id) -> None:
    with get_db_session() as db:
        ev = one(
            db,
            """UPDATE integration_webhook_events SET status = 'processing',
                claimed_at = now(), attempts = attempts + 1
            WHERE id = :id AND attempts < :n AND (status = 'received'
                OR (status = 'processing' AND claimed_at < now() - interval '10 minutes'))
            RETURNING *""",
            id=event_id,
            n=MAX_ATTEMPTS,
        )
        if not ev:
            return
        row = (
            one(
                db,
                f"SELECT * FROM integrations WHERE id = :i AND {core.LIVE}",
                i=ev["integration_id"],
            )
            if ev["integration_id"]
            else None
        )
    a, status, err = adapter(ev["provider"]), "processed", None
    try:
        if not row:
            raise ValueError("The integration was disconnected")
        key = ev["external_event_id"].removeprefix(f"{row['id']}:")
        e = Event(key, ev["event_type"], ev["payload_json"])
        out = core.call(
            a,
            core.with_creds(row, lambda cr: a.handle_webhook(cr, row["config_json"], e)),
            timeout=90,
        )
        if out.revoked:
            with get_db_session() as db:
                _drop(db, row)
                core.log(
                    db,
                    row["org_id"],
                    row["user_id"] or row["connected_by"],
                    a.name,
                    "integration.revoked",
                    f"integration:{a.provider}",
                    f"{a.name} access was revoked at the provider",
                )
        else:
            store(row, out.result)
            if out.recording:
                frag, state = out.recording
                with get_db_session() as db:
                    run(
                        db,
                        """UPDATE external_meetings SET recording_status = :s, updated_at = now()
                        WHERE org_id = :org AND rep_id = CAST(:r AS uuid)
                          AND position(:f in meeting_url) > 0
                          AND now() BETWEEN start_time - interval '30 minutes' AND end_time""",
                        s=state,
                        org=row["org_id"],
                        r=str(row["user_id"]) if row["user_id"] else None,
                        f=frag,
                    )
            if out.resync and a.syncs:
                sync(row["id"])
    except Exception as e:
        cause = e.__cause__ or e
        if not isinstance(e, ValueError):
            logger.exception("webhook %s failed", event_id)
        final = type(cause) is ValueError or ev["attempts"] >= MAX_ATTEMPTS
        status, err = ("failed" if final else "received"), core.explain(a.name, e)[:500]
    with get_db_session() as db:
        # Transcripts live on the call once handled; don't keep a second copy here.
        run(
            db,
            """UPDATE integration_webhook_events SET status = CAST(:s AS varchar),
                   error_message = :e, processed_at = CASE WHEN :s = 'received' THEN NULL ELSE now() END,
                   payload_json = CASE WHEN :s = 'processed' THEN '{}'::jsonb ELSE payload_json END
                   WHERE id = :id""",
            s=status,
            e=err,
            id=event_id,
        )
