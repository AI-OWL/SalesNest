"""Drive and Notion documents in the shared RAG tables, each carrying its own access list.

They live in the `acl:<org>` namespace, which no existing reader queries. `allowed()` is the
only way in.
"""

from __future__ import annotations

import asyncio
from uuid import uuid4

from app.core.database import get_db_session
from app.features.admin_portal import service as portal
from app.features.admin_portal.service import Ctx, ids, js, one, q, run
from app.features.analytics_hub import data as hub

_MINE = "organization_id = :org AND vector_namespace = :ns AND session_id LIKE 'acl:%'"


def _scope(org_id) -> dict:
    return {"org": org_id, "ns": f"acl:{org_id}"}


def _teams(db, org_id, user_id) -> set[str]:
    return {str(m["team_id"]) for m in portal._memberships(db, org_id) if m["user_id"] == user_id}


def permits(acl: dict, user_id: str, email: str, teams: set[str]) -> bool:
    if acl.get("owner") == user_id or acl.get("sharing") == "workspace":
        return True
    mode = acl.get("sharing")
    if mode == "team":
        return bool(teams & set(acl.get("teams") or []))
    if mode == "source" and email:
        return email in (acl.get("emails") or []) or email.rsplit("@", 1)[-1] in (
            acl.get("domains") or []
        )
    return False


def allowed(c: Ctx, shared_only: bool = False) -> list[dict]:
    """ACL documents this viewer may read. `shared_only` keeps those the whole workspace sees."""
    from app.features.admin_portal.knowledge import _COLS

    rows = hub.optional(
        c.db,
        lambda: q(
            c.db,
            f"SELECT {_COLS} FROM onboarding_rag_documents WHERE {_MINE} "
            "ORDER BY created_at DESC LIMIT 500",
            **_scope(c.org_id),
        ),
    )
    if not rows:
        return []
    rows = [r for r in rows if isinstance((r["metadata"] or {}).get("acl"), dict)]
    # Documents leave with the person who connected them.
    owners = {str(r["metadata"]["acl"].get("owner")) for r in rows}
    here = {
        str(r["id"])
        for r in q(
            c.db,
            "SELECT id FROM profiles WHERE organization_id = :org "
            "AND id = ANY(CAST(:o AS uuid[]))",
            org=c.org_id,
            o=ids(owners),
        )
    }
    rows = [r for r in rows if r["metadata"]["acl"].get("owner") in here]
    if shared_only:
        return [r for r in rows if r["metadata"]["acl"].get("sharing") == "workspace"]
    me = one(c.db, "SELECT lower(email) AS e FROM profiles WHERE id = :u", u=c.user_id) or {}
    teams = _teams(c.db, c.org_id, c.user_id)
    return [
        r for r in rows if permits(r["metadata"]["acl"], str(c.user_id), me.get("e") or "", teams)
    ]


def for_bot(c: Ctx, bot: dict) -> list[dict]:
    """Grounding is baked into the prompt, so it must suit everyone who can play the bot."""
    owner = bot.get("created_by")
    private = bot.get("privacy_mode") == "private" and owner
    if private and not one(
        c.db,
        "SELECT 1 AS x FROM playground_scenario_assignments WHERE scenario_id = CAST(:s AS uuid) "
        "AND user_id <> :o LIMIT 1",
        s=str(bot.get("scenario_id") or uuid4()),
        o=owner,
    ):
        from dataclasses import replace

        return allowed(replace(c, user_id=owner))
    return allowed(c, shared_only=True)


def lookup(
    c: Ctx, question: str, vec=None, limit: int = 3000, shared_only: bool = False
) -> tuple[str, bool]:
    """(passages, whether any came from a document not shared with the whole workspace)."""
    from app.features.admin_portal.knowledge import retrieve

    docs = allowed(c, shared_only)
    if not docs:
        return "", False
    text = retrieve(c, question, vec, limit=limit, extra=docs)
    private = any(
        d["metadata"]["acl"].get("sharing") != "workspace" and f"[{d['title']}]" in text
        for d in docs
    )
    return text, private


# --- writing ---


def _stored(db, row) -> dict[str, dict]:
    return {
        r["metadata"]["acl"]["external_id"]: r
        for r in q(
            db,
            f"SELECT id, job_id, session_id, metadata FROM onboarding_rag_documents WHERE {_MINE} "
            "AND metadata::jsonb -> 'acl' ->> 'integration_id' = :i",
            i=str(row["id"]),
            **_scope(row["org_id"]),
        )
    }


def _drop(db, docs: list[dict]) -> None:
    if not docs:
        return
    gone = ids(d["id"] for d in docs)
    run(db, "DELETE FROM onboarding_rag_chunks WHERE document_id = ANY(CAST(:d AS uuid[]))", d=gone)
    run(db, "DELETE FROM onboarding_rag_documents WHERE id = ANY(CAST(:d AS uuid[]))", d=gone)
    run(
        db,
        "DELETE FROM onboarding_rag_jobs WHERE id = ANY(CAST(:d AS uuid[]))",
        d=ids(d["job_id"] for d in docs),
    )


def _republish(db, row, doc_ids) -> None:
    from .core import context, member

    doc_ids = [str(d) for d in doc_ids]
    if not doc_ids:
        return
    bots = q(
        db,
        "SELECT * FROM ai_roleplay_bots WHERE org_id = :org AND archived_at IS NULL "
        "AND scenario_id IS NOT NULL AND grounding_doc_ids && CAST(:d AS text[])",
        org=row["org_id"],
        d=ids(doc_ids),
    )
    auth = member(db, row["org_id"], row["user_id"]) if bots else None
    if auth:
        c = context(db, auth)
        for b in bots:
            portal._publish(c, b)


def forget(db, row, keep=()) -> None:
    """Remove this connection's documents except `keep`, and refresh bots that used them."""
    gone = [d for k, d in _stored(db, row).items() if k not in keep]
    _drop(db, gone)
    _republish(db, row, [d["id"] for d in gone])


def restrict(db, row, picks: dict) -> None:
    """Apply sharing changes at once."""
    changed = []
    for k, d in _stored(db, row).items():
        acl, mode = d["metadata"]["acl"], picks[k]["sharing"]
        if acl.get("sharing") != mode:
            acl = {
                **acl,
                "sharing": mode,
                "teams": (
                    sorted(_teams(db, row["org_id"], row["user_id"])) if mode == "team" else []
                ),
            }
            run(
                db,
                "UPDATE onboarding_rag_documents SET metadata = metadata::jsonb || CAST(:m AS jsonb) "
                "WHERE id = :id",
                m=js({"acl": acl}),
                id=d["id"],
            )
            changed.append(d["id"])
    _republish(db, row, changed)


def store(row: dict, docs: list) -> dict[str, str]:
    """Upsert synced documents. Returns external id -> version for incremental syncs."""
    from app.features.admin_portal import knowledge as kb
    from app.features.onboarding_rag import vector_store as vs

    picks = {p["id"]: p for p in row["config_json"].get("documents") or []}
    versions, touched = {}, []
    for d in docs:
        pick = picks.get(d.external_id)
        if not pick or d.gone:
            continue
        chunks, vecs, title, size = [], None, "", 0
        if not d.unchanged:
            title = " ".join(kb._clean(d.title).split())[:200] or "Untitled"
            body = kb._clean(d.body)
            if len(body) < 10:
                continue
            doc = kb.text_to_document(title, body, "document")
            chunks, size = kb.chunk_document(doc), len(body)
            vecs = asyncio.run(kb._embed([ch.content_text for ch in chunks]))
        with get_db_session() as db:
            # The connection or selection may have changed while we were embedding.
            live = one(
                db,
                "SELECT config_json FROM integrations WHERE id = :i "
                "AND status <> 'disconnected' FOR UPDATE",
                i=row["id"],
            )
            now = {p["id"]: p for p in (live or {}).get("config_json", {}).get("documents") or []}
            if d.external_id not in now:
                continue
            sharing = now[d.external_id].get("sharing", "private")
            acl = {
                "owner": str(row["user_id"]),
                "integration_id": str(row["id"]),
                "provider": row["provider"],
                "external_id": d.external_id,
                "sharing": sharing,
                "emails": d.emails,
                "domains": d.domains,
                "teams": (
                    sorted(_teams(db, row["org_id"], row["user_id"])) if sharing == "team" else []
                ),
            }
            old = _stored(db, row).get(d.external_id)
            if d.unchanged:
                if not old:
                    continue
                if old["metadata"]["acl"] != acl:
                    run(
                        db,
                        "UPDATE onboarding_rag_documents SET metadata = metadata::jsonb || "
                        "CAST(:m AS jsonb) WHERE id = :id",
                        m=js({"acl": acl}),
                        id=old["id"],
                    )
                    touched.append(old["id"])
                versions[d.external_id] = d.version
                continue
            meta = js(
                {
                    "acl": acl,
                    "url": d.url,
                    "added_by": str(row["user_id"]),
                    "rag": {"status": "ready", "progress": 100, "embedded": False},
                }
            )
            sc = _scope(row["org_id"])
            if old:
                did, sid = old["id"], old["session_id"]
                run(db, "DELETE FROM onboarding_rag_chunks WHERE document_id = :id", id=did)
                run(
                    db,
                    "UPDATE onboarding_rag_documents SET filename = :t, char_count = :n, "
                    "metadata = CAST(:m AS jsonb) WHERE id = :id",
                    t=title,
                    n=size,
                    m=meta,
                    id=did,
                )
                touched.append(did)
            else:
                sid = f"acl:{uuid4()}"  # unguessable: onboarding sessions are readable by id
                job = one(
                    db,
                    """INSERT INTO onboarding_rag_jobs (session_id, status, progress,
                    organization_id, vector_namespace) VALUES (:s, 'completed', 100, :org, :ns)
                    RETURNING id""",
                    s=sid,
                    **sc,
                )["id"]
                did = one(
                    db,
                    """INSERT INTO onboarding_rag_documents (session_id, job_id, filename,
                    source_type, char_count, metadata, organization_id, vector_namespace)
                    VALUES (:s, :j, :t, 'document', :n, CAST(:m AS jsonb), :org, :ns) RETURNING id""",
                    s=sid,
                    j=job,
                    t=title,
                    n=size,
                    m=meta,
                    **sc,
                )["id"]
            payload = [
                {
                    **vs._row_payload(sid, str(did), ch, None, row["org_id"]),
                    "vector_namespace": sc["ns"],
                }
                for ch in chunks
            ]
            if payload:
                db.execute(vs._INSERT_TEXT_ONLY_SQL, payload)
        if vecs and kb._store_vectors(did, row["org_id"], chunks, vecs):
            with get_db_session() as db:
                run(
                    db,
                    """UPDATE onboarding_rag_documents SET metadata = jsonb_set(
                    metadata::jsonb, '{rag,embedded}', 'true') WHERE id = :id""",
                    id=did,
                )
        if d.version:
            versions[d.external_id] = d.version
    with get_db_session() as db:
        _republish(db, row, touched)
        forget(db, row, keep={d.external_id for d in docs if not d.gone and d.external_id in picks})
    return versions


def listing(c: Ctx) -> list[dict]:
    return [
        {
            "id": str(r["id"]),
            "title": r["title"],
            "url": r["metadata"].get("url"),
            "provider": r["metadata"]["acl"]["provider"],
            "sharing": r["metadata"]["acl"]["sharing"],
            "mine": r["metadata"]["acl"]["owner"] == str(c.user_id),
            "chars": r["chars"],
        }
        for r in allowed(c)
    ]
