"""Shared access rules, deals, stakeholders, and touchpoints."""

from __future__ import annotations

import hashlib
import re
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db_session
from app.features.admin_portal import service as portal
from app.features.admin_portal.service import (
    LANGUAGES,
    SKILLS,
    Act,
    Ctx,
    audit,
    ids,
    load_activity,
    name_of,
    now_utc,
    one,
    q,
    run,
)
from app.features.analytics_v2.metrics import as_utc
from app.features.integrations.core import context, is_staff
from app.features.integrations.core import sha as digest  # noqa: F401

from . import schemas as s

EPOCH = datetime(2000, 1, 1, tzinfo=timezone.utc)
MANUAL = "salesnest"  # pipelines.provider for deals created here
# Fields the connected CRM owns on synced deals.
CRM_OWNED = {"title", "company_name", "value", "stage", "close_date", "probability", "status"}


def norm(t: str) -> str:
    """Like call_review._norm, but keeps non-Latin scripts."""
    return " ".join(re.findall(r"\w+", (t or "").lower()))


def verbatim(quote: Optional[str], source: str) -> str:
    """The quote when it really occurs in `source`, else an empty string."""
    quote = (quote or "").strip().strip("\"“”'").strip()
    n = norm(quote)
    return quote[:500] if len(n) >= 8 and f" {n} " in f" {norm(source)} " else ""


def strip_invented(answer: str, source: str) -> str:
    """Drop quotation marks around anything the source doesn't contain."""

    def keep(m):
        inner = m.group(1) or m.group(2)
        return m.group(0) if f" {norm(inner)} " in f" {norm(source)} " else inner

    return re.sub(r'"([^"\n]{12,})"|\u201c([^\u201d\n]{12,})\u201d', keep, answer)


def clamp(v: Optional[int], lo: int = 0, hi: int = 100) -> Optional[int]:
    return None if v is None else max(lo, min(hi, int(v)))


def get_context(auth) -> dict:
    with get_db_session() as db:
        c = context(db, auth)
        one(db, "SELECT 1 AS x FROM review_queue_items LIMIT 1")  # 503 before the migration
        rp = c.prefs.roleplay_settings
        return {
            "org_id": c.org_id,
            "user_id": c.user_id,
            "is_admin": is_staff(c),
            "sees_all": c.sees_all,
            "members": [{"id": m.id, "label": m.name} for m in c.reps.values()],
            "skills": [{"id": k, "label": v} for k, v in SKILLS.items()],
            "languages": [{"id": k, "label": LANGUAGES[k]} for k in rp.enabled_languages],
            "multi_party_enabled": rp.multi_party_enabled,
            "screen_aware_enabled": rp.screen_aware_enabled,
            "concern_score": c.prefs.defaults.concern_score,
            "pass_score": c.prefs.defaults.pass_score,
            "ai_enabled": bool(settings.OPENAI_API_KEY),
            "email_enabled": email_enabled(),
        }


def email_enabled() -> bool:
    return bool(settings.REVIEW_EMAIL_DELIVERY_ENABLED and settings.RESEND_API_KEY)


# --- deals ---


def scope(c: Ctx, col: str = "d.owner_id") -> tuple[str, dict]:
    """SQL limiting rows to owners this viewer may see. Unowned rows need full access."""
    if c.sees_all:
        return "TRUE", {}
    return f"{col} = ANY(CAST(:vis AS uuid[]))", {"vis": ids(c.allowed)}


_DEAL = """SELECT d.id, d.title, d.company_name, d.value::float AS value,
    coalesce(d.currency, 'USD') AS currency, st.name AS stage, d.close_date, d.probability,
    d.forecast_category, d.next_step, coalesce(d.status, 'open') AS status, d.owner_id,
    d.provider, d.external_id, d.contact_emails, d.custom_fields, d.created_at, d.updated_at,
    d.coach_json, d.coach_fingerprint, d.coach_at, p.full_name, p.email
    FROM deals d LEFT JOIN pipeline_stages st ON st.id = d.stage_id
    LEFT JOIN profiles p ON p.id = d.owner_id
    WHERE d.org_id = :org AND d.deleted_at IS NULL"""


def synced(d: dict) -> bool:
    return bool(d["provider"] and d["external_id"])


def deal(c: Ctx, deal_id: UUID, lock: bool = False) -> dict:
    where, p = scope(c)
    row = one(
        c.db,
        f"{_DEAL} AND d.id = :id AND {where}" + (" FOR UPDATE OF d" if lock else ""),
        org=c.org_id,
        id=deal_id,
        **p,
    )
    if not row:
        raise LookupError("Deal not found")
    return row


def deal_out(d: dict) -> dict:
    hide = {
        "coach_json",
        "coach_fingerprint",
        "full_name",
        "email",
        "external_id",
        "contact_emails",
    }
    out = {k: v for k, v in d.items() if k not in hide}
    out["owner_name"] = name_of(d["full_name"], d["email"]) if d["owner_id"] else None
    out["crm_synced"] = synced(d)
    out["custom_fields"] = d["custom_fields"] if isinstance(d["custom_fields"], dict) else {}
    out["forecast_verdict"] = (d["coach_json"] or {}).get("forecast", {}).get("verdict")
    return out


def list_deals(auth, status: Optional[str] = None) -> list[dict]:
    with get_db_session() as db:
        c = context(db, auth)
        where, p = scope(c)
        if status:
            where += " AND coalesce(d.status, 'open') = :st"
            p["st"] = status
        rows = q(
            db,
            f"{_DEAL} AND {where} ORDER BY d.updated_at DESC NULLS LAST LIMIT 300",
            org=c.org_id,
            **p,
        )
        stats = {
            r["deal_id"]: r
            for r in q(
                db,
                """SELECT d.id AS deal_id,
                    (SELECT count(*) FROM deal_stakeholders x WHERE x.deal_id = d.id) AS stakeholders,
                    (SELECT count(*) FROM deal_touchpoints x WHERE x.deal_id = d.id) AS touchpoints,
                    (SELECT max(occurred_at) FROM deal_touchpoints x WHERE x.deal_id = d.id)
                        AS last_touch_at,
                    (SELECT count(*) FROM review_queue_items x WHERE x.deal_id = d.id
                        AND x.status = 'pending') AS pending_reviews
                   FROM deals d WHERE d.id = ANY(CAST(:i AS uuid[]))""",
                i=ids(r["id"] for r in rows),
            )
        }
        return [
            {**deal_out(r), **{k: v for k, v in stats[r["id"]].items() if k != "deal_id"}}
            for r in rows
        ]


def _owner(c: Ctx, owner_id: Optional[UUID]) -> UUID:
    owner_id = owner_id or c.user_id
    if owner_id != c.user_id and (not is_staff(c) or owner_id not in c.reps):
        raise PermissionError("You can't assign deals to that person")
    return owner_id


def _stage(c: Ctx, name: Optional[str]) -> tuple[UUID, UUID]:
    portal._lock(c.db, c.org_id)
    pipe = one(
        c.db,
        """INSERT INTO pipelines (user_id, org_id, provider, name)
           VALUES (:u, :org, :p, 'SalesNest')
           ON CONFLICT (org_id, provider) WHERE provider IS NOT NULL
           DO UPDATE SET provider = EXCLUDED.provider RETURNING id""",
        u=c.user_id,
        org=c.org_id,
        p=MANUAL,
    )["id"]
    stage = one(
        c.db,
        """INSERT INTO pipeline_stages (pipeline_id, name) VALUES (:p, :n)
           ON CONFLICT (pipeline_id, name) DO UPDATE SET name = EXCLUDED.name RETURNING id""",
        p=pipe,
        n=(name or "").strip() or "Open",
    )["id"]
    return pipe, stage


def _blank(v):
    return None if v == "" else v


def create_deal(auth, body: s.DealCreate) -> dict:
    with get_db_session() as db:
        c = context(db, auth)
        owner = _owner(c, body.owner_id)
        pipe, stage = _stage(c, body.stage)
        f = {k: _blank(v) for k, v in body.model_dump(exclude={"stage", "owner_id"}).items()}
        row = one(
            db,
            f"""INSERT INTO deals (org_id, user_id, owner_id, pipeline_id, stage_id, status,
                    {', '.join(f)})
                VALUES (:org, :u, :o, :p, :st, 'open', {', '.join(':' + k for k in f)})
                RETURNING id""",
            org=c.org_id,
            u=c.user_id,
            o=owner,
            p=pipe,
            st=stage,
            **f,
        )
        audit(c, "deal.created", "Created a deal", owner)
        return deal_out(deal(c, row["id"]))


def update_deal(auth, deal_id: UUID, body: s.DealUpdate) -> dict:
    changes = {
        k: _blank(v)
        for k, v in body.model_dump(exclude_unset=True).items()
        if v is not None or k not in ("title", "status", "owner_id", "stage")
    }
    with get_db_session() as db:
        c = context(db, auth)
        d = deal(c, deal_id, lock=True)
        changes = {k: v for k, v in changes.items() if v != d.get(k)}
        if synced(d) and CRM_OWNED & set(changes):
            raise ValueError(
                "This deal syncs from your CRM. Change those fields there or through the "
                "review queue."
            )
        if "owner_id" in changes:
            if not is_staff(c):
                raise PermissionError("Only admins can reassign deals")
            _owner(c, changes["owner_id"])
        if "stage" in changes:
            changes["pipeline_id"], changes["stage_id"] = _stage(c, changes.pop("stage"))
        if changes:
            run(
                db,
                f"UPDATE deals SET {', '.join(f'{k} = :{k}' for k in changes)}, "
                "updated_at = now() WHERE id = :id AND org_id = :org",
                id=deal_id,
                org=c.org_id,
                **changes,
            )
            audit(c, "deal.updated", "Updated a deal", d["owner_id"])
        return deal_out(deal(c, deal_id))


def delete_deal(auth, deal_id: UUID) -> None:
    with get_db_session() as db:
        c = context(db, auth)
        d = deal(c, deal_id, lock=True)
        if synced(d):
            raise ValueError("This deal syncs from your CRM. Remove it there.")
        run(
            db, "UPDATE deals SET deleted_at = now(), updated_at = now() WHERE id = :id", id=deal_id
        )
        run(
            db,
            "UPDATE real_calls SET deal_id = NULL WHERE deal_id = :id AND org_id = :org",
            id=deal_id,
            org=c.org_id,
        )
        audit(c, "deal.deleted", "Deleted a deal", d["owner_id"])


# --- stakeholders ---

_PERSON = "id, name, title, email, role, sentiment, created_at"


def stakeholders(c: Ctx, d: dict) -> list[dict]:
    """Stored stakeholders. CRM contacts on a synced deal are added the first time."""
    if d["contact_emails"]:
        run(
            c.db,
            """INSERT INTO deal_stakeholders (org_id, deal_id, name, title, email)
               SELECT :org, :d, left(coalesce(nullif(trim(k.full_name), ''),
                   nullif(trim(concat_ws(' ', k.first_name, k.last_name)), ''), e), 160),
                   left(k.job_title, 160), left(lower(e), 255)
               FROM unnest(CAST(:e AS text[])) e
               LEFT JOIN LATERAL (SELECT * FROM contacts x WHERE x.org_id = :org
                   AND lower(x.email) = lower(e) AND x.deleted_at IS NULL LIMIT 1) k ON TRUE
               ON CONFLICT DO NOTHING""",
            org=c.org_id,
            d=d["id"],
            e=list(d["contact_emails"])[:25],
        )
    return q(
        c.db,
        f"SELECT {_PERSON} FROM deal_stakeholders WHERE deal_id = :d AND org_id = :org "
        "ORDER BY created_at, name LIMIT 50",
        d=d["id"],
        org=c.org_id,
    )


def _person(body: s.StakeholderIn) -> dict:
    return {k: _blank(v) for k, v in body.model_dump().items()}


def _email_free(c: Ctx, deal_id: UUID, email: Optional[str], but: Optional[UUID] = None):
    if email and one(
        c.db,
        "SELECT 1 AS x FROM deal_stakeholders WHERE deal_id = :d "
        "AND lower(email) = :e AND id IS DISTINCT FROM CAST(:b AS uuid)",
        d=deal_id,
        e=email,
        b=str(but) if but else None,
    ):
        raise ValueError("A stakeholder with that email is already on this deal")


def add_stakeholder(auth, deal_id: UUID, body: s.StakeholderIn) -> dict:
    with get_db_session() as db:
        c = context(db, auth)
        deal(c, deal_id, lock=True)
        _email_free(c, deal_id, body.email)
        return one(
            db,
            f"""INSERT INTO deal_stakeholders (org_id, deal_id, name, title, email, role, sentiment)
                VALUES (:org, :d, :name, :title, :email, :role, :sentiment) RETURNING {_PERSON}""",
            org=c.org_id,
            d=deal_id,
            **_person(body),
        )


def update_stakeholder(auth, deal_id: UUID, sid: UUID, body: s.StakeholderIn) -> dict:
    with get_db_session() as db:
        c = context(db, auth)
        deal(c, deal_id, lock=True)
        _email_free(c, deal_id, body.email, sid)
        row = one(
            db,
            f"""UPDATE deal_stakeholders SET name = :name, title = :title, email = :email,
                    role = :role, sentiment = :sentiment
                WHERE id = :id AND deal_id = :d RETURNING {_PERSON}""",
            id=sid,
            d=deal_id,
            **_person(body),
        )
        if not row:
            raise LookupError("Stakeholder not found")
        return row


def delete_stakeholder(auth, deal_id: UUID, sid: UUID) -> None:
    with get_db_session() as db:
        c = context(db, auth)
        d = deal(c, deal_id, lock=True)
        row = one(
            db,
            "DELETE FROM deal_stakeholders WHERE id = :id AND deal_id = :d " "RETURNING email",
            id=sid,
            d=deal_id,
        )
        if not row:
            raise LookupError("Stakeholder not found")
        if row["email"] and row["email"] in [e.lower() for e in d["contact_emails"] or []]:
            raise ValueError("This contact comes from your CRM. Remove it there.")


# --- touchpoints ---


def calls_by_id(c: Ctx, call_ids) -> dict[UUID, Act]:
    """Real calls this viewer may see, after routing and privacy rules."""
    call_ids = [i for i in call_ids if i]
    if not call_ids:
        return {}
    acts = load_activity(
        c, list(c.reps), EPOCH, now_utc() + timedelta(days=1), "real", among=call_ids
    )
    return {a.id: a for a in acts}


def touchpoints(c: Ctx, deal_id: UUID, limit: int = 100) -> list[dict]:
    rows = q(
        c.db,
        """SELECT id, kind, source, direction, call_id, subject, body, sentiment, quotes,
               occurred_at FROM deal_touchpoints WHERE deal_id = :d AND org_id = :org
           ORDER BY occurred_at DESC LIMIT :n""",
        d=deal_id,
        org=c.org_id,
        n=limit,
    )
    from . import scoring  # scoring imports this module

    calls = calls_by_id(c, [r["call_id"] for r in rows])
    evals = scoring._evals(c, list(calls)) if calls else {}
    out = []
    for r in rows:
        if r["call_id"]:
            a = calls.get(r["call_id"])
            if not a:
                continue
            r.update(
                subject=f"Call with {a.title}" if a.title else "Call",
                body=a.extra.get("summary"),
                score=scoring.merged(a, evals.get(a.id))[0],
                outcome=a.extra.get("outcome"),
                objections=[{"objection": o, "overcome": w} for o, w in a.objections[:6]],
                act=a,
            )
        out.append(r)
    return out


def touch_out(t: dict) -> dict:
    return {k: v for k, v in t.items() if k != "act"}


def add_touchpoint(auth, deal_id: UUID, body: s.TouchpointIn) -> dict:
    at = as_utc(body.occurred_at) if body.occurred_at else now_utc()
    if at > now_utc() + timedelta(minutes=5):
        raise ValueError("A touchpoint can't be in the future")
    with get_db_session() as db:
        c = context(db, auth)
        deal(c, deal_id)
        return one(
            db,
            """INSERT INTO deal_touchpoints (org_id, deal_id, kind, direction, subject, body,
                   occurred_at, created_by)
               VALUES (:org, :d, :kind, :direction, :subject, :body, :at, :u)
               RETURNING id, kind, source, direction, call_id, subject, body, sentiment, quotes,
                   occurred_at""",
            org=c.org_id,
            d=deal_id,
            at=at,
            u=c.user_id,
            **body.model_dump(exclude={"occurred_at"}),
        )


def link_call(auth, deal_id: UUID, call_id: UUID) -> None:
    with get_db_session() as db:
        c = context(db, auth)
        d = deal(c, deal_id)
        a = calls_by_id(c, [call_id]).get(call_id)
        if not a:
            raise LookupError("Call not found")
        if not is_staff(c) and a.rep_id != d["owner_id"]:
            raise PermissionError("You can only link your own calls")
        # The trg_revenue_link_call trigger writes the touchpoint.
        if not run(
            db,
            "UPDATE real_calls SET deal_id = :d, updated_at = now() WHERE id = :id "
            "AND org_id = :org AND (deal_id IS NULL OR deal_id = :d)",
            d=deal_id,
            id=call_id,
            org=c.org_id,
        ):
            raise ValueError("That call is already linked to another deal")


def delete_touchpoint(auth, deal_id: UUID, tid: UUID) -> None:
    with get_db_session() as db:
        c = context(db, auth)
        deal(c, deal_id)
        row = one(
            db,
            "SELECT call_id FROM deal_touchpoints WHERE id = :id AND deal_id = :d",
            id=tid,
            d=deal_id,
        )
        if not row:
            raise LookupError("Touchpoint not found")
        if row["call_id"]:
            if row["call_id"] not in calls_by_id(c, [row["call_id"]]):
                raise LookupError("Touchpoint not found")
            run(
                db,
                "UPDATE real_calls SET deal_id = NULL, updated_at = now() WHERE id = :c",
                c=row["call_id"],
            )
        run(db, "DELETE FROM deal_touchpoints WHERE id = :id", id=tid)


def log_touch(
    db: Session, org_id, deal_id, *, kind, source, subject, body, external_id, direction="outbound"
) -> None:
    run(
        db,
        """INSERT INTO deal_touchpoints (org_id, deal_id, kind, source, direction, external_id,
               subject, body) VALUES (:org, :d, :k, :s, :dir, :e, :sub, :b)
           ON CONFLICT DO NOTHING""",
        org=org_id,
        d=deal_id,
        k=kind,
        s=source,
        dir=direction,
        e=str(external_id),
        sub=subject[:300],
        b=body,
    )
