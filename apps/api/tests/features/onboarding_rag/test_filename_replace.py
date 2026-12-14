"""Replace-on-reupload for onboarding RAG uploaded files (source_type=document)."""

from __future__ import annotations

import logging
import pytest

from app.config import settings
from app.features.onboarding_rag import pipeline, vector_store
from app.features.onboarding_rag.extractor_llm import ExtractedField


class TrackingStore:
    """In-memory store with real replace helpers backed by document_rows."""

    def __init__(self) -> None:
        self.jobs: dict = {}
        self.document_rows: list[dict] = []
        self.maps: dict = {}
        self._seq = 0
        self.delete_calls: list[tuple] = []

    def create_job(self, session_id, unreadable_files=None):
        job_id = f"job-{self._seq}"
        self._seq += 1
        self.jobs[job_id] = {"id": job_id, "session_id": session_id, "status": "pending"}
        return job_id

    def update_job(self, job_id, **kw):
        self.jobs.setdefault(job_id, {}).update(kw)

    def list_document_ids_for_replace(self, session_id, filename, *, source_type="document"):
        return [
            r["id"]
            for r in self.document_rows
            if r["session_id"] == session_id
            and r["filename"] == filename
            and r["source_type"] == source_type
        ]

    def delete_superseded_documents(
        self, session_id, filename, keep_document_id, superseded_ids
    ):
        self.delete_calls.append(
            (session_id, filename, keep_document_id, list(superseded_ids))
        )
        drop = {str(i) for i in superseded_ids if str(i) != str(keep_document_id)}
        self.document_rows = [r for r in self.document_rows if r["id"] not in drop]
        return len(drop)

    def add_document(self, session_id, job_id, **kw):
        self._seq += 1
        doc_id = f"doc-{self._seq}"
        row = {"id": doc_id, "session_id": session_id, "job_id": job_id, **kw}
        self.document_rows.append(row)
        return doc_id

    def list_documents(self, session_id):
        return [
            {
                "id": r["id"],
                "filename": r["filename"],
                "section_id": (r.get("metadata") or {}).get("section_id"),
            }
            for r in self.document_rows
            if r["session_id"] == session_id
        ]

    def upsert_autofill_map(
        self, session_id, *, job_id, status, fields, generated=False, gap_report=None
    ):
        self.maps[session_id] = {
            "status": status,
            "fields": dict(fields),
            "generated": generated,
            "gap_report": gap_report,
        }

    def get_autofill_map(self, session_id):
        return self.maps.get(session_id)

    def merge_autofill_fields(self, session_id, new_fields):
        cur = self.maps.setdefault(session_id, {"status": "completed", "fields": {}})
        cur["fields"].update(new_fields)

    def append_unreadable_files(self, job_id, files):
        pass

    def reset_gap_email_delivery(self, session_id):
        pass


def _patch_replace_pipeline(monkeypatch, tracking: TrackingStore, *, store_written=3):
    from app.features.onboarding_rag import gap_check

    monkeypatch.setattr(pipeline, "store", tracking)
    monkeypatch.setattr(
        gap_check,
        "get_uploaded_section_ids",
        lambda session_id: {
            str(d["section_id"]).strip()
            for d in tracking.list_documents(session_id)
            if d.get("section_id") and str(d["section_id"]).strip() in gap_check.REQUIRED_SECTIONS
        },
    )
    monkeypatch.setattr(settings, "ONBOARDING_RAG_TIER_SMALL_TOKENS", 10_000_000)

    async def fake_embed(texts):
        return [[0.0] * 4 for _ in texts]

    monkeypatch.setattr(pipeline, "embed_texts", fake_embed)

    def counting_store(*a, **k):
        return store_written

    monkeypatch.setattr(vector_store, "store_chunks", counting_store)
    monkeypatch.setattr(vector_store, "store_chunks_text_only", counting_store)
    monkeypatch.setattr(vector_store, "all_chunks", lambda *a, **k: [])
    monkeypatch.setattr(vector_store, "search", lambda *a, **k: [])

    def extract_result(group_name, specs, chunks):
        first = specs[0]
        return {
            first.key: ExtractedField(value="v", confidence=0.95, source_numbers=[1]),
        }

    async def fake_extract_group(group_name, specs, chunks):
        return extract_result(group_name, specs, chunks)

    monkeypatch.setattr(pipeline, "extract_group", fake_extract_group)


async def _ingest_document_text(monkeypatch, tracking, session_id, filename, text, source_type="document"):
    _patch_replace_pipeline(monkeypatch, tracking)
    sources = [
        pipeline.SourceInput(text=text, filename=filename, source_type=source_type),
    ]
    job_id = tracking.create_job(session_id)
    await pipeline.run_ingestion(job_id, session_id, sources)


@pytest.mark.asyncio
async def test_document_replace_removes_superseded_rows(monkeypatch):
    tracking = TrackingStore()
    tracking.document_rows.append(
        {
            "id": "doc-old",
            "session_id": "sess-1",
            "job_id": "j0",
            "filename": "deck.pdf",
            "source_type": "document",
            "metadata": {},
        }
    )
    await _ingest_document_text(
        monkeypatch, tracking, "sess-1", "deck.pdf", "New deck body. " * 30
    )
    deck_rows = [r for r in tracking.document_rows if r["filename"] == "deck.pdf"]
    assert len(deck_rows) == 1
    assert deck_rows[0]["id"] != "doc-old"
    assert tracking.delete_calls
    assert tracking.delete_calls[0][3] == ["doc-old"]


@pytest.mark.asyncio
async def test_other_filename_leaves_historic_duplicate_untouched(monkeypatch):
    tracking = TrackingStore()
    tracking.document_rows.append(
        {
            "id": "legacy-dup",
            "session_id": "sess-2",
            "job_id": "j0",
            "filename": "deck.pdf",
            "source_type": "document",
            "metadata": {},
        }
    )
    await _ingest_document_text(
        monkeypatch, tracking, "sess-2", "other.pdf", "Other file. " * 30
    )
    assert any(r["id"] == "legacy-dup" for r in tracking.document_rows)
    assert not any(c[1] == "deck.pdf" for c in tracking.delete_calls)


@pytest.mark.asyncio
async def test_zero_chunks_written_does_not_delete(monkeypatch):
    tracking = TrackingStore()
    tracking.document_rows.append(
        {
            "id": "doc-keep",
            "session_id": "sess-3",
            "job_id": "j0",
            "filename": "deck.pdf",
            "source_type": "document",
            "metadata": {},
        }
    )
    _patch_replace_pipeline(monkeypatch, tracking, store_written=0)
    sources = [
        pipeline.SourceInput(
            text="Still chunkable text. " * 20,
            filename="deck.pdf",
            source_type="document",
        )
    ]
    job_id = tracking.create_job("sess-3")
    await pipeline.run_ingestion(job_id, "sess-3", sources)
    assert any(r["id"] == "doc-keep" for r in tracking.document_rows)
    assert not tracking.delete_calls


@pytest.mark.asyncio
async def test_delete_failure_after_store_leaves_prior_document(monkeypatch):
    tracking = TrackingStore()
    tracking.document_rows.append(
        {
            "id": "doc-prior",
            "session_id": "sess-del",
            "job_id": "j0",
            "filename": "deck.pdf",
            "source_type": "document",
            "metadata": {},
        }
    )
    _patch_replace_pipeline(monkeypatch, tracking)

    def boom_delete(session_id, filename, keep_document_id, superseded_ids):
        raise RuntimeError("delete failed")

    tracking.delete_superseded_documents = boom_delete  # type: ignore[method-assign]
    sources = [
        pipeline.SourceInput(text="body " * 40, filename="deck.pdf", source_type="document")
    ]
    job_id = tracking.create_job("sess-del")
    await pipeline.run_ingestion(job_id, "sess-del", sources)
    assert any(r["id"] == "doc-prior" for r in tracking.document_rows)
    assert tracking.jobs[job_id]["status"] == "failed"


@pytest.mark.asyncio
async def test_store_failure_does_not_delete_superseded(monkeypatch):
    tracking = TrackingStore()
    tracking.document_rows.append(
        {
            "id": "doc-prior",
            "session_id": "sess-4",
            "job_id": "j0",
            "filename": "deck.pdf",
            "source_type": "document",
            "metadata": {},
        }
    )
    _patch_replace_pipeline(monkeypatch, tracking)

    def boom(*a, **k):
        raise RuntimeError("store failed")

    monkeypatch.setattr(vector_store, "store_chunks", boom)
    monkeypatch.setattr(vector_store, "store_chunks_text_only", boom)

    sources = [pipeline.SourceInput(text="body " * 40, filename="deck.pdf", source_type="document")]
    job_id = tracking.create_job("sess-4")
    await pipeline.run_ingestion(job_id, "sess-4", sources)
    assert any(r["id"] == "doc-prior" for r in tracking.document_rows)
    assert not tracking.delete_calls


@pytest.mark.asyncio
async def test_notes_website_quick_answer_not_replaced(monkeypatch):
    tracking = TrackingStore()
    for row in (
        {"id": "n1", "filename": "notes.txt", "source_type": "note"},
        {"id": "w1", "filename": "website.txt", "source_type": "website"},
        {
            "id": "q1",
            "filename": "quick-answer-company-one-liner.txt",
            "source_type": "admin_quick_answer",
        },
    ):
        tracking.document_rows.append(
            {**row, "session_id": "sess-5", "job_id": "j0", "metadata": {}}
        )

    _patch_replace_pipeline(monkeypatch, tracking)
    sources = [
        pipeline.SourceInput(text="note v2", filename="notes.txt", source_type="note"),
        pipeline.SourceInput(text="site v2", filename="website.txt", source_type="website"),
        pipeline.SourceInput(
            text="answer v2",
            filename="quick-answer-company-one-liner.txt",
            source_type="admin_quick_answer",
        ),
    ]
    job_id = tracking.create_job("sess-5")
    await pipeline.run_ingestion(job_id, "sess-5", sources)

    assert not tracking.delete_calls
    assert len([r for r in tracking.document_rows if r["filename"] == "notes.txt"]) == 2


@pytest.mark.asyncio
async def test_filename_replaced_log_emitted(monkeypatch, caplog):
    tracking = TrackingStore()
    tracking.document_rows.append(
        {
            "id": "doc-a",
            "session_id": "sess-log",
            "job_id": "j0",
            "filename": "deck.pdf",
            "source_type": "document",
            "metadata": {},
        }
    )
    with caplog.at_level(logging.INFO, logger="app.features.onboarding_rag.pipeline"):
        await _ingest_document_text(
            monkeypatch, tracking, "sess-log", "deck.pdf", "Logged replace. " * 20
        )
    assert any(
        "onboarding_rag.filename_replaced" in r.message
        and "sess-log" in r.message
        and "deck.pdf" in r.message
        for r in caplog.records
    )


def test_delete_superseded_only_snapshot_ids_on_tracking_store():
    tracking = TrackingStore()
    tracking.document_rows = [
        {"id": "old-1", "session_id": "s", "filename": "f.pdf", "source_type": "document"},
        {"id": "old-2", "session_id": "s", "filename": "f.pdf", "source_type": "document"},
        {"id": "other-file", "session_id": "s", "filename": "other.pdf", "source_type": "document"},
    ]
    n = tracking.delete_superseded_documents("s", "f.pdf", "new-keep", ["old-1"])
    assert n == 1
    assert {r["id"] for r in tracking.document_rows} == {"old-2", "other-file"}