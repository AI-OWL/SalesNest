"""Keyword and semantic search over scored calls."""

from __future__ import annotations

import asyncio
import math

from app.core.config import settings
from app.core.database import get_db_session
from app.features.admin_portal.service import Ctx, ids, js, one, q, run

MAX_SCAN = 300
MIN_SIMILARITY = 0.3


def text_of(r: dict) -> str:
    ev = r["evidence"] if isinstance(r["evidence"], list) else []
    return "\n".join(
        filter(
            None,
            [
                r["summary"],
                r["call_type"],
                ", ".join(r["competitors"] or []),
                *(o.get("objection") for o in r["objections"] or []),
                *(
                    " ".join(filter(None, (m.get("label"), m.get("quote"), m.get("note"))))
                    for m in r["moments"] or []
                ),
                *(
                    " ".join(filter(None, (e.get("quote"), e.get("rationale"))))
                    for e in ev
                    if isinstance(e, dict)
                ),
            ],
        )
    )[:6000]


def embed_calls(limit: int = 64) -> int:
    """Index recent calls in workspaces that use MCP."""
    from app.features.admin_portal.knowledge import _embed

    if not settings.OPENAI_API_KEY:
        return 0
    with get_db_session() as db:
        rows = q(
            db,
            """SELECT s.id, s.objections, s.moments, s.evidence, s.competitors,
                coalesce(r.call_type, p.call_type) AS call_type,
                coalesce(nullif(e.summary, ''), r.summary) AS summary
            FROM call_scores s LEFT JOIN real_calls r ON r.id = s.real_call_id
            LEFT JOIN practice_sessions p ON p.id = s.practice_session_id
            LEFT JOIN call_evaluations e ON e.org_id = s.org_id AND e.source_id = s.id
            WHERE s.search_embedded_at IS NULL AND s.scored_at > now() - interval '180 days'
              AND (EXISTS (SELECT 1 FROM mcp_api_keys k WHERE k.org_id = s.org_id AND k.revoked_at IS NULL)
                OR EXISTS (SELECT 1 FROM mcp_oauth_clients k WHERE k.org_id = s.org_id AND k.revoked_at IS NULL))
            ORDER BY s.scored_at DESC LIMIT :n""",
            n=limit,
        )
    todo = [(r["id"], t) for r in rows if (t := text_of(r)).strip()]
    vecs = asyncio.run(_embed([t for _, t in todo])) if todo else []
    if vecs is None:
        return 0
    got = {i: v for (i, _), v in zip(todo, vecs)}
    with get_db_session() as db:
        for r in rows:
            v = got.get(r["id"])
            run(
                db,
                """UPDATE call_scores SET search_embedded_at = now(), search_embedding =
                CASE WHEN :v = 'null' THEN NULL ELSE ARRAY(SELECT jsonb_array_elements_text(
                    CAST(:v AS jsonb))::real) END WHERE id = :id""",
                v=js([round(x, 5) for x in v]) if v else "null",
                id=r["id"],
            )
    return len(got)


def vector(org_id, query: str):
    """Embed a query only when this workspace has indexed calls. Call outside a DB session."""
    from app.features.admin_portal.knowledge import _vector

    if not query.strip() or not settings.OPENAI_API_KEY:
        return None
    with get_db_session() as db:
        hit = one(
            db,
            "SELECT 1 AS x FROM call_scores WHERE org_id = :org "
            "AND search_embedding IS NOT NULL LIMIT 1",
            org=org_id,
        )
    return _vector(query) if hit else None


def cosine(a, b) -> float:
    n = math.sqrt(sum(x * x for x in a) * sum(x * x for x in b))
    return sum(x * y for x, y in zip(a, b)) / n if n else 0.0


def rank(c: Ctx, query: str, texts: dict, vec=None) -> list:
    """Ids from `texts` (id -> searchable text), fusing keyword and semantic rankings."""
    from app.features.admin_portal.knowledge import rank as words

    keys = list(texts)
    lexical = [keys[i] for score, i in words(query, [texts[k] for k in keys]) if score >= 0.5]
    near = []
    if vec:
        # ponytail: brute-force cosine over MAX_SCAN rows; move to a pgvector index at scale.
        rows = q(
            c.db,
            "SELECT id, search_embedding FROM call_scores WHERE org_id = :org "
            "AND id = ANY(CAST(:i AS uuid[])) AND search_embedding IS NOT NULL",
            org=c.org_id,
            i=ids(keys[:MAX_SCAN]),
        )
        sims = sorted(
            ((cosine(vec, r["search_embedding"]), r["id"]) for r in rows), key=lambda x: -x[0]
        )
        near = [i for sim, i in sims[:50] if sim >= MIN_SIMILARITY]
    fused: dict = {}
    for ranking in (lexical, near):
        for n, i in enumerate(ranking):
            fused[i] = fused.get(i, 0) + 1 / (20 + n)
    return sorted(fused, key=lambda i: -fused[i])
