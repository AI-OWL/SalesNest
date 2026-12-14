"""
Guarded integration tests for the onboarding RAG SQL layer (store + vector_store).

These exercise the *real* SQL against a Postgres with the pgvector extension. They run
automatically only when a pgvector DB is reachable; otherwise the whole module is skipped.

To point at a DB explicitly (e.g. your Supabase direct URL or a local container):

    set ONBOARDING_RAG_TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres

If unset, a local default (postgres@localhost:5432) is probed. The tests namespace every
row by a unique session id and delete them on teardown, so they are safe to run against a
scratch database. The migration (idempotent) is applied automatically.
"""

from __future__ import annotations

import hashlib
import os
import uuid
from contextlib import contextmanager
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.features.onboarding_rag import pipeline, store, vector_store
from app.features.onboarding_rag.chunking import Chunk

_MIGRATIONS_DIR = Path(__file__).resolve().parents[3] / "migrations"
# Order matters: later files ALTER tables created by onboarding_rag.sql.
MIGRATION_PATHS = [
    _MIGRATIONS_DIR / "onboarding_rag.sql",
    _MIGRATIONS_DIR / "onboarding_rag_gap_report.sql",
    _MIGRATIONS_DIR / "onboarding_rag_gap_email.sql",
    _MIGRATIONS_DIR / "onboarding_rag_field_dates.sql",
]


def _candidate_url() -> str:
    url = (
        os.environ.get("ONBOARDING_RAG_TEST_DATABASE_URL")
        or os.environ.get("PGVECTOR_TEST_URL")
        or "postgresql+psycopg2://postgres:postgres@localhost:5432/postgres"
    )
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
    return url


def _reachable_url():
    """Return a usable pgvector DB URL, or None if not reachable / no vector extension."""
    url = _candidate_url()
    try:
        eng = create_engine(url, connect_args={"connect_timeout": 3})
        with eng.connect() as conn:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            conn.commit()
            conn.execute(text("SELECT '[1,0,0]'::vector"))
        eng.dispose()
        return url
    except Exception:
        return None


_DB_URL = _reachable_url()

pytestmark = pytest.mark.skipif(
    _DB_URL is None,
    reason="no reachable pgvector Postgres (set ONBOARDING_RAG_TEST_DATABASE_URL to run)",
)

DIM = settings.EMBEDDING_DIMENSIONS


def _unit(i: int):
    """Unit vector with a 1.0 at index i — gives deterministic cosine ordering."""
    v = [0.0] * DIM
    v[i % DIM] = 1.0
    return v


def _h(text_: str) -> str:
    return hashlib.sha256(text_.encode("utf-8")).hexdigest()


def _chunk(idx: int, page: int, fname: str, body: str, source_type: str = "document") -> Chunk:
    return Chunk(
        chunk_index=idx,
        page_no=page,
        section=None,
        source_type=source_type,
        filename=fname,
        content_text=body,
        content_hash=_h(body),
    )


@pytest.fixture(scope="module")
def pg_engine():
    eng = create_engine(_DB_URL, connect_args={"connect_timeout": 5})
    try:
        with eng.begin() as conn:
            for path in MIGRATION_PATHS:
                conn.exec_driver_sql(path.read_text(encoding="utf-8"))
    except Exception as e:  # pragma: no cover - environment dependent
        eng.dispose()
        pytest.skip(f"could not apply onboarding_rag migration: {e}")
    yield eng
    eng.dispose()


@pytest.fixture()
def rag_session(pg_engine, monkeypatch):
    """Patch the store/vector_store DB session to the test engine; yield a unique session id."""
    TestSession = sessionmaker(bind=pg_engine, autocommit=False, autoflush=False)

    @contextmanager
    def _session():
        db = TestSession()
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    monkeypatch.setattr(store, "get_db_session", _session)
    monkeypatch.setattr(vector_store, "get_db_session", _session)

    sid = f"itest-{uuid.uuid4()}"
    yield sid

    # Teardown: delete everything for this session (jobs cascade docs+chunks).
    with pg_engine.begin() as conn:
        conn.execute(
            text("DELETE FROM onboarding_rag_autofill_maps WHERE session_id=:s"), {"s": sid}
        )
        conn.execute(text("DELETE FROM onboarding_rag_jobs WHERE session_id=:s"), {"s": sid})
        conn.execute(text("DELETE FROM onboarding_rag_chunks WHERE session_id=:s"), {"s": sid})
        conn.execute(text("DELETE FROM onboarding_rag_documents WHERE session_id=:s"), {"s": sid})


# ---------------------------------------------------------------------------
# Jobs
# ---------------------------------------------------------------------------
def test_job_lifecycle(rag_session):
    sid = rag_session
    job_id = store.create_job(sid)
    job = store.get_job(job_id)
    assert job is not None
    assert job["status"] == "pending"
    assert job["session_id"] == sid

    store.update_job(
        job_id,
        status="completed",
        tier="small",
        progress=100,
        stats={"documents": 2, "fields_filled": 5},
    )
    job = store.get_job(job_id)
    assert job["status"] == "completed"
    assert job["tier"] == "small"
    assert job["progress"] == 100
    stats = job["stats"]
    if isinstance(stats, str):
        import json

        stats = json.loads(stats)
    assert stats["documents"] == 2


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------
def test_documents_listing(rag_session):
    sid = rag_session
    job_id = store.create_job(sid)
    store.add_document(
        sid,
        job_id,
        filename="a.pdf",
        source_type="document",
        num_pages=3,
        char_count=100,
        extraction_backend="basic",
    )
    store.add_document(
        sid,
        job_id,
        filename="notes.txt",
        source_type="note",
        num_pages=1,
        char_count=20,
        extraction_backend="text",
    )
    docs = store.list_documents(sid)
    assert {d["filename"] for d in docs} == {"a.pdf", "notes.txt"}


# ---------------------------------------------------------------------------
# Vector storage + cosine search
# ---------------------------------------------------------------------------
def test_store_and_search_vectors_orders_by_cosine(rag_session):
    sid = rag_session
    job_id = store.create_job(sid)
    doc_id = store.add_document(
        sid,
        job_id,
        filename="deck.pdf",
        source_type="document",
        num_pages=3,
        char_count=30,
        extraction_backend="basic",
    )

    chunks = [
        _chunk(0, 1, "deck.pdf", "alpha content"),
        _chunk(1, 2, "deck.pdf", "beta content"),
        _chunk(2, 3, "deck.pdf", "gamma content"),
    ]
    embeddings = [_unit(0), _unit(1), _unit(2)]
    written = vector_store.store_chunks(sid, doc_id, chunks, embeddings)
    assert written == 3

    # Query nearest to chunk index 1 (beta).
    hits = vector_store.search(sid, _unit(1), top_k=3)
    assert len(hits) == 3
    assert hits[0].chunk_index == 1
    assert hits[0].page_no == 2
    assert hits[0].distance <= hits[1].distance <= hits[2].distance

    all_rows = vector_store.all_chunks(sid)
    assert len(all_rows) == 3
    assert {r.chunk_index for r in all_rows} == {0, 1, 2}


def test_text_only_chunks_excluded_from_ann_search(rag_session):
    sid = rag_session
    job_id = store.create_job(sid)
    doc_id = store.add_document(
        sid,
        job_id,
        filename="notes.txt",
        source_type="note",
        num_pages=1,
        char_count=10,
        extraction_backend="text",
    )
    n = vector_store.store_chunks_text_only(
        sid, doc_id, [_chunk(0, 1, "notes.txt", "just text", "note")]
    )
    assert n == 1

    # all_chunks returns it (no embedding required)...
    assert len(vector_store.all_chunks(sid)) == 1
    # ...but ANN search filters out NULL embeddings.
    assert vector_store.search(sid, _unit(0), top_k=5) == []


def test_delete_session_clears_chunks(rag_session):
    sid = rag_session
    job_id = store.create_job(sid)
    doc_id = store.add_document(
        sid,
        job_id,
        filename="d.pdf",
        source_type="document",
        num_pages=1,
        char_count=5,
        extraction_backend="basic",
    )
    vector_store.store_chunks(sid, doc_id, [_chunk(0, 1, "d.pdf", "x")], [_unit(0)])
    assert vector_store.all_chunks(sid)

    vector_store.delete_session(sid)
    assert vector_store.all_chunks(sid) == []


# ---------------------------------------------------------------------------
# Autofill map upsert / merge
# ---------------------------------------------------------------------------
def test_autofill_map_upsert_and_merge(rag_session):
    sid = rag_session
    job_id = store.create_job(sid)

    store.upsert_autofill_map(
        sid,
        job_id=job_id,
        status="partial",
        fields={"icp.ideal_customer_profile": {"value": "VPs", "confidence": 0.8}},
    )
    m = store.get_autofill_map(sid)
    assert m["status"] == "partial"
    assert m["fields"]["icp.ideal_customer_profile"]["value"] == "VPs"
    assert m["generated_at"] is None

    store.upsert_autofill_map(
        sid,
        job_id=job_id,
        status="completed",
        fields={
            "icp.ideal_customer_profile": {"value": "VPs"},
            "products.top_competitors": {"value": ["X"]},
        },
        generated=True,
    )
    m = store.get_autofill_map(sid)
    assert m["status"] == "completed"
    assert m["generated_at"] is not None

    store.merge_autofill_fields(sid, {"communication.core_values": {"value": ["honesty"]}})
    m = store.get_autofill_map(sid)
    assert set(m["fields"]) == {
        "icp.ideal_customer_profile",
        "products.top_competitors",
        "communication.core_values",
    }


# ---------------------------------------------------------------------------
# Filename replace-on-reupload (document uploads only)
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_db_document_replace_one_row_and_chunk_set(rag_session, monkeypatch):
    sid = rag_session
    job1 = store.create_job(sid)
    doc_old = store.add_document(
        sid,
        job1,
        filename="deck.pdf",
        source_type="document",
        num_pages=1,
        char_count=5,
        extraction_backend="basic",
    )
    vector_store.store_chunks(
        sid,
        doc_old,
        [_chunk(0, 1, "deck.pdf", "old alpha content")],
        [_unit(0)],
    )

    async def fake_embed(texts):
        return [_unit(1) for _ in texts]

    monkeypatch.setattr(pipeline, "embed_texts", fake_embed)
    monkeypatch.setattr(settings, "ONBOARDING_RAG_TIER_SMALL_TOKENS", 10_000_000)

    async def minimal_extract(group_name, specs, chunks):
        return {}

    monkeypatch.setattr(pipeline, "extract_group", minimal_extract)

    sources = [
        pipeline.SourceInput(
            text="new beta content for deck",
            filename="deck.pdf",
            source_type="document",
        )
    ]
    job2 = store.create_job(sid)
    await pipeline.run_ingestion(job2, sid, sources)

    docs = [d for d in store.list_documents(sid) if d["filename"] == "deck.pdf"]
    assert len(docs) == 1
    assert docs[0]["id"] != doc_old
    rows = vector_store.all_chunks(sid, limit=50)
    assert len(rows) == 1
    assert "beta" in rows[0].content_text


def test_delete_superseded_documents_sql_guard(rag_session):
    sid = rag_session
    job = store.create_job(sid)
    old = store.add_document(
        sid,
        job,
        filename="x.pdf",
        source_type="document",
        num_pages=1,
        char_count=10,
        extraction_backend="text",
    )
    keep = store.add_document(
        sid,
        job,
        filename="x.pdf",
        source_type="document",
        num_pages=1,
        char_count=10,
        extraction_backend="text",
    )
    n = store.delete_superseded_documents(sid, "x.pdf", keep, [old, keep])
    assert n == 1
    assert store.list_document_ids_for_replace(sid, "x.pdf") == [keep]


def test_preexisting_duplicate_rows_not_auto_cleaned(rag_session):
    sid = rag_session
    job = store.create_job(sid)
    d1 = store.add_document(
        sid,
        job,
        filename="dup.pdf",
        source_type="document",
        num_pages=1,
        char_count=1,
        extraction_backend="basic",
    )
    d2 = store.add_document(
        sid,
        job,
        filename="dup.pdf",
        source_type="document",
        num_pages=1,
        char_count=1,
        extraction_backend="basic",
    )
    store.create_job(sid)
    store.add_document(
        sid,
        job,
        filename="other.pdf",
        source_type="document",
        num_pages=1,
        char_count=1,
        extraction_backend="basic",
    )
    assert set(store.list_document_ids_for_replace(sid, "dup.pdf")) == {d1, d2}
