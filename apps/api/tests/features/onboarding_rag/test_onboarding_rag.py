"""
Intensive tests for the onboarding RAG autofill system.

External dependencies (Postgres/pgvector, OpenAI, Docling) are mocked so the full
orchestration is exercised deterministically. One real DOCX extraction validates the
basic backend path end-to-end.
"""

from __future__ import annotations

import io
from pathlib import Path

import pytest
from fastapi import HTTPException
from starlette.background import BackgroundTasks
from starlette.datastructures import Headers, UploadFile

from app.features.onboarding_rag import (
    chunking,
    embeddings,
    extraction,
    field_registry,
    gap_check,
    pipeline,
)
from app.features.onboarding_rag import routes as rag_routes
from app.features.onboarding_rag import vector_store
from app.features.onboarding_rag.extraction import ExtractedDocument, ExtractedPage
from app.features.onboarding_rag.extractor_llm import ContextChunk, ExtractedField
from app.features.onboarding_rag.field_registry import FIELD_BY_KEY
from app.features.onboarding_rag.vector_store import RetrievedChunk


# ---------------------------------------------------------------------------
# Gap check (DNA health >= 80% when org DNA exists; upload presence fallback)
# ---------------------------------------------------------------------------
def test_gap_check_section_complete_when_document_uploaded(monkeypatch):
    monkeypatch.setattr(
        gap_check,
        "get_uploaded_section_ids",
        lambda sid: {"company", "product", "icp", "objections", "sales-process", "team-culture"},
    )
    monkeypatch.setattr(gap_check, "_resolve_organization_id", lambda sid, org_id=None: None)
    report = gap_check.evaluate_gap_report("sess-1", "job-1")
    assert report["overall"] == "gaps_found"  # anything-else still missing (presence fallback)
    assert report["scoring_mode"] == "upload_presence"
    company = next(s for s in report["sections"] if s["section_id"] == "company")
    assert company["status"] == "complete"
    assert company["missing_fields"] == []
    assert report["missing"] == 1
    assert report["gap_sections"] == ["anything-else"]


def test_gap_check_section_incomplete_when_no_uploads(monkeypatch):
    monkeypatch.setattr(gap_check, "get_uploaded_section_ids", lambda sid: set())
    monkeypatch.setattr(gap_check, "_resolve_organization_id", lambda sid, org_id=None: None)
    report = gap_check.evaluate_gap_report("sess-2", "job-2")
    assert report["overall"] == "gaps_found"
    icp = next(s for s in report["sections"] if s["section_id"] == "icp")
    assert icp["status"] == "incomplete"
    assert icp["label"] == "Ideal Customer Profile"
    assert icp["missing_fields"] == []
    assert report["uploaded"] == 0
    assert report["missing"] == 7


def test_gap_check_all_sections_uploaded_is_complete_presence_fallback(monkeypatch):
    monkeypatch.setattr(
        gap_check,
        "get_uploaded_section_ids",
        lambda sid: set(gap_check.REQUIRED_SECTIONS),
    )
    monkeypatch.setattr(gap_check, "_resolve_organization_id", lambda sid, org_id=None: None)
    report = gap_check.evaluate_gap_report("sess-3", None)
    assert report["overall"] == "complete"
    assert report["missing"] == 0
    assert report["uploaded"] == 7
    assert report["scoring_mode"] == "upload_presence"


def test_gap_check_dna_below_threshold_is_gaps_found(monkeypatch):
    class _FakeDna:
        company_name = "Acme"

    monkeypatch.setattr(gap_check, "_resolve_organization_id", lambda sid, org_id=None: "org-1")
    monkeypatch.setattr(gap_check, "_load_company_dna", lambda org_id, db=None: _FakeDna())
    monkeypatch.setattr(
        gap_check,
        "_evaluate_from_dna",
        lambda dna: (
            [
                {
                    "section_id": "company",
                    "label": "Company Overview",
                    "status": "incomplete",
                    "missing_fields": ["Industry", "Market niche"],
                },
                {
                    "section_id": "product",
                    "label": "Products & Services",
                    "status": "incomplete",
                    "missing_fields": ["Core product or service"],
                },
            ]
            + [
                {
                    "section_id": sid,
                    "label": gap_check.section_display_name(sid),
                    "status": "incomplete",
                    "missing_fields": ["Field"],
                }
                for sid in gap_check.REQUIRED_SECTIONS[2:]
            ],
            "gaps_found",
            43,
        ),
    )
    report = gap_check.evaluate_gap_report("sess-dna", "job-dna", organization_id="org-1")
    assert report["overall"] == "gaps_found"
    assert report["dna_pct"] == 43
    assert report["scoring_mode"] == "dna_health"
    company = next(s for s in report["sections"] if s["section_id"] == "company")
    assert company["missing_fields"] == ["Industry", "Market niche"]


def test_gap_check_dna_at_threshold_is_complete(monkeypatch):
    class _FakeDna:
        company_name = "Acme Corp"

    monkeypatch.setattr(gap_check, "_resolve_organization_id", lambda sid, org_id=None: "org-2")
    monkeypatch.setattr(gap_check, "_load_company_dna", lambda org_id, db=None: _FakeDna())

    def _all_complete(dna):
        sections = [
            {
                "section_id": sid,
                "label": gap_check.section_display_name(sid),
                "status": "complete",
                "missing_fields": [],
            }
            for sid in gap_check.REQUIRED_SECTIONS
        ]
        return sections, "complete", 80

    monkeypatch.setattr(gap_check, "_evaluate_from_dna", _all_complete)
    report = gap_check.evaluate_gap_report("sess-ok", None, organization_id="org-2")
    assert report["overall"] == "complete"
    assert report["dna_pct"] == 80
    assert report["missing"] == 0
    assert all(s["missing_fields"] == [] for s in report["sections"])


def test_gap_check_all_sections_complete_forces_overall_complete(monkeypatch):
    import app.features.company_dna.service as dna_service

    class _FakeDna:
        company_name = "Acme Corp"

    monkeypatch.setattr(gap_check, "_resolve_organization_id", lambda sid, org_id=None: "org-2")
    monkeypatch.setattr(gap_check, "_load_company_dna", lambda org_id, db=None: _FakeDna())

    monkeypatch.setattr(
        gap_check,
        "_sections_from_dna",
        lambda dna: [
            {
                "section_id": sid,
                "label": gap_check.section_display_name(sid),
                "status": "complete",
                "missing_fields": [],
            }
            for sid in gap_check.REQUIRED_SECTIONS
        ],
    )

    # Simulate low health score despite section-level completeness.
    monkeypatch.setattr(dna_service, "recalculate_health_scores", lambda dna: {"overall": 0})

    report = gap_check.evaluate_gap_report("sess-all-complete", None, organization_id="org-2")
    assert report["overall"] == "complete"
    assert report["missing"] == 0
    assert report["dna_pct"] >= gap_check.DNA_COMPLETENESS_THRESHOLD


def test_gap_check_get_uploaded_section_ids_from_documents(monkeypatch):
    from app.features.onboarding_rag import store

    monkeypatch.setattr(
        store,
        "list_documents",
        lambda sid: [
            {"section_id": "company"},
            {"section_id": "icp"},
            {"section_id": None},
            {"section_id": "unknown-tab"},
        ],
    )
    uploaded = gap_check.get_uploaded_section_ids("sess-x")
    assert uploaded == {"company", "icp"}


# ---------------------------------------------------------------------------
# Field registry
# ---------------------------------------------------------------------------
def test_field_registry_keys_unique_and_well_formed():
    specs = field_registry.FIELD_SPECS
    assert len(specs) >= 25
    keys = [s.key for s in specs]
    assert len(keys) == len(set(keys)), "duplicate field keys"
    for s in specs:
        assert s.key == f"{s.step_key}.{s.question_key}"
        assert s.kind in ("text", "short", "list")
        assert 0.0 < s.auto_apply_threshold <= 1.0
        assert s.query.strip()
        assert s.group


def test_field_registry_groups_cover_all_specs():
    grouped = field_registry.groups()
    total = sum(len(v) for v in grouped.values())
    assert total == len(field_registry.FIELD_SPECS)
    # group_order lists each group exactly once
    order = field_registry.group_order()
    assert sorted(order) == sorted(grouped.keys())
    assert len(order) == len(set(order))


def test_field_keys_match_known_onboarding_questions():
    # Sanity: a few keys the frontend QUESTION_TO_HANDLER expects must exist.
    for key in (
        "company_setup.organization_name",
        "icp.ideal_customer_profile",
        "products.top_competitors",
        "communication.core_values",
    ):
        assert key in FIELD_BY_KEY


# ---------------------------------------------------------------------------
# Embeddings literal
# ---------------------------------------------------------------------------
def test_pgvector_literal_format():
    lit = embeddings.to_pgvector_literal([0.1, -0.2, 3.0])
    assert lit.startswith("[") and lit.endswith("]")
    assert lit == "[0.1,-0.2,3]"


# ---------------------------------------------------------------------------
# Chunking
# ---------------------------------------------------------------------------
def test_chunk_document_preserves_pages_and_metadata():
    doc = ExtractedDocument(
        filename="deck.pdf",
        source_type="document",
        pages=[
            ExtractedPage(page_no=1, text="# Overview\n" + ("alpha " * 400)),
            ExtractedPage(page_no=2, text="beta " * 50),
        ],
        num_pages=2,
    )
    chunks = chunking.chunk_document(doc, start_index=0)
    assert chunks, "expected chunks"
    # Indices are contiguous and increasing
    assert [c.chunk_index for c in chunks] == list(range(len(chunks)))
    # Page 1 produced multiple chunks (long), page 2 at least one
    pages = {c.page_no for c in chunks}
    assert pages == {1, 2}
    # Heading captured as section for page 1 chunks
    p1 = [c for c in chunks if c.page_no == 1]
    assert any(c.section and "Overview" in c.section for c in p1)
    assert any("[Section: Overview]" in c.content_text for c in p1)
    for c in chunks:
        assert c.filename == "deck.pdf"
        assert len(c.content_hash) == 64


def test_chunk_document_keeps_nested_h2_breadcrumbs():
    doc = ExtractedDocument(
        filename="playbook.md",
        source_type="document",
        pages=[
            ExtractedPage(
                page_no=1,
                text=(
                    "# Sales Process\nintro text\n"
                    "## Pricing & deal economics\nACV is $24k annual.\n"
                    "# More\n"
                    "## Top competitors\nGong and Seismic.\n"
                    "## Sales motion\nOutbound-led with inbound.\n"
                ),
            )
        ],
        num_pages=1,
    )
    chunks = chunking.chunk_document(doc, start_index=0)
    sections = {c.section for c in chunks}
    assert any(s and "Pricing" in s for s in sections)
    assert any(s and "competitors" in (s or "").lower() for s in sections)
    assert any(s and "motion" in (s or "").lower() for s in sections)
    assert any("Sales Process > Pricing" in (c.section or "") for c in chunks)
    for c in chunks:
        assert c.filename == "playbook.md"
        assert len(c.content_hash) == 64


def test_chunk_document_empty_pages():
    doc = ExtractedDocument(filename="x.pdf", pages=[ExtractedPage(1, "   ")], num_pages=1)
    assert chunking.chunk_document(doc) == []


# ---------------------------------------------------------------------------
# Extraction helpers
# ---------------------------------------------------------------------------
def test_supported_extension():
    assert extraction.supported_extension("a.pdf")
    assert extraction.supported_extension("b.DOCX")
    assert extraction.supported_extension("c.pptx")
    assert extraction.supported_extension("d.png")
    assert not extraction.supported_extension("e.exe")
    assert not extraction.supported_extension("noext")


def test_approx_token_count():
    assert extraction.approx_token_count("") == 0
    assert extraction.approx_token_count("a" * 400) == 100


def test_text_to_document():
    doc = extraction.text_to_document("notes.txt", "  hello world  ", "note")
    assert doc.source_type == "note"
    assert doc.pages and doc.pages[0].text == "hello world"
    assert doc.full_text == "hello world"

    empty = extraction.text_to_document("n.txt", "   ", "note")
    assert empty.pages == []


def test_resolve_backend_defaults_to_basic_without_docling(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "ONBOARDING_RAG_EXTRACTION_BACKEND", "auto")
    monkeypatch.setattr(settings, "DOCLING_PROJECT_DIR", "")
    assert extraction._resolve_backend(".pdf") == "basic"
    # docling-only formats still route to docling even without a dir (then fail gracefully)
    assert extraction._resolve_backend(".pptx") == "docling"


def test_real_docx_extraction(tmp_path: Path):
    docx = pytest.importorskip("docx")
    path = tmp_path / "sample.docx"
    d = docx.Document()
    d.add_paragraph("SalesNest sells AI sales training to mid-market SaaS teams.")
    d.add_paragraph("Our ideal customers are VP Sales at 50-500 person companies.")
    d.save(path)

    doc = extraction.extract_document(path)
    assert doc is not None
    assert doc.backend == "basic"
    assert "SalesNest" in doc.full_text
    assert "ideal customers" in doc.full_text


# ---------------------------------------------------------------------------
# Pipeline pure functions
# ---------------------------------------------------------------------------
def test_decide_tier(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "ONBOARDING_RAG_TIER_SMALL_TOKENS", 100)
    monkeypatch.setattr(settings, "ONBOARDING_RAG_TIER_MEDIUM_TOKENS", 200)
    assert pipeline._decide_tier(50) == "small"
    assert pipeline._decide_tier(100) == "small"
    assert pipeline._decide_tier(150) == "medium"
    assert pipeline._decide_tier(500) == "large"


def test_policy_thresholds():
    spec = FIELD_BY_KEY["icp.ideal_customer_profile"]  # threshold 0.78
    assert pipeline._policy(spec, "value", 0.9) == "auto_apply"
    assert pipeline._policy(spec, "value", 0.6) == "suggest"
    assert pipeline._policy(spec, "value", 0.2) == "skip"
    assert pipeline._policy(spec, "", 0.99) == "skip"
    assert pipeline._policy(spec, [], 0.99) == "skip"


def test_normalize_value_list_and_text():
    list_spec = FIELD_BY_KEY["products.top_competitors"]
    assert pipeline._normalize_value(list_spec, ["A", " B ", ""]) == ["A", "B"]
    assert pipeline._normalize_value(list_spec, "A\n- B\n• C") == ["A", "B", "C"]
    assert pipeline._normalize_value(list_spec, None) == []

    text_spec = FIELD_BY_KEY["icp.ideal_customer_profile"]
    assert pipeline._normalize_value(text_spec, "  hi ") == "hi"
    assert pipeline._normalize_value(text_spec, None) == ""


def test_build_field_value_maps_sources():
    spec = FIELD_BY_KEY["icp.ideal_customer_profile"]
    by_number = {
        1: RetrievedChunk(1, 12, None, "document", "deck.pdf", "ctx", 0.1),
        2: RetrievedChunk(2, 3, None, "website", "site", "ctx", 0.2),
    }
    ext = ExtractedField(value="VP Sales at SaaS cos", confidence=0.91, source_numbers=[1, 2, 1])
    fv = pipeline._build_field_value(spec, ext, by_number)
    assert fv.autofill == "auto_apply"
    assert fv.value == "VP Sales at SaaS cos"
    # Deduped sources (1 appears twice)
    assert len(fv.sources) == 2
    assert fv.sources[0].filename == "deck.pdf" and fv.sources[0].page == 12


# ---------------------------------------------------------------------------
# extractor_llm
# ---------------------------------------------------------------------------
def test_build_context_numbers_and_caps():
    chunks = [
        ContextChunk(1, 0, "deck.pdf", 4, "document", "hello world"),
        ContextChunk(2, 1, "site", None, "website", "more text"),
    ]
    ctx = pipeline.__dict__  # noqa: F841 (keep import side-effect parity)
    from app.features.onboarding_rag.extractor_llm import build_context

    out = build_context(chunks)
    assert "[1] (deck.pdf, p.4)" in out
    assert "[2] (site)" in out
    assert "hello world" in out


async def test_extract_group_parses_llm_json(monkeypatch):
    from app.features.onboarding_rag import extractor_llm

    specs = field_registry.groups()["icp"]

    async def fake_chat_json(system, user, **kwargs):
        return {
            "fields": {
                "icp.ideal_customer_profile": {
                    "value": "VP Sales at mid-market SaaS",
                    "confidence": 0.88,
                    "source_chunks": [1],
                },
                "icp.pain_points": {
                    "value": ["slow ramp", "no playbook"],
                    "confidence": 0.7,
                    "source_chunks": [1, 2],
                },
                "not_a_real_field": {"value": "ignore me", "confidence": 1.0},
            }
        }

    monkeypatch.setattr(extractor_llm, "openai_chat_json", fake_chat_json)
    chunks = [ContextChunk(1, 0, "deck.pdf", 1, "document", "text")]
    out = await extractor_llm.extract_group("icp", specs, chunks)

    assert "icp.ideal_customer_profile" in out
    assert out["icp.ideal_customer_profile"].confidence == 0.88
    assert out["icp.pain_points"].value == ["slow ramp", "no playbook"]
    # unknown field key is dropped
    assert "not_a_real_field" not in out


async def test_extract_group_handles_llm_failure(monkeypatch):
    from app.features.onboarding_rag import extractor_llm

    async def boom(*a, **k):
        raise RuntimeError("openai down")

    monkeypatch.setattr(extractor_llm, "openai_chat_json", boom)
    out = await extractor_llm.extract_group(
        "icp", field_registry.groups()["icp"], [ContextChunk(1, 0, "f", 1, "document", "t")]
    )
    assert out == {}


async def test_extract_group_empty_chunks_returns_empty():
    from app.features.onboarding_rag import extractor_llm

    out = await extractor_llm.extract_group("icp", field_registry.groups()["icp"], [])
    assert out == {}


# ---------------------------------------------------------------------------
# Full pipeline orchestration (mocked store / vector / LLM)
# ---------------------------------------------------------------------------
class FakeStore:
    """In-memory stand-in for the persistence layer."""

    def __init__(self):
        self.jobs = {}
        self.docs = []
        self.maps = {}

    def update_job(self, job_id, **kw):
        self.jobs.setdefault(job_id, {}).update(kw)

    def add_document(self, session_id, job_id, **kw):
        self.docs.append({"session_id": session_id, **kw})
        return f"doc-{len(self.docs)}"

    def list_documents(self, session_id):
        out = []
        for d in self.docs:
            if d.get("session_id") != session_id:
                continue
            meta = d.get("metadata") or {}
            if isinstance(meta, str):
                meta = {}
            section_id = meta.get("section_id") if isinstance(meta, dict) else None
            out.append(
                {
                    "id": d.get("id", ""),
                    "filename": d.get("filename", ""),
                    "section_id": section_id,
                }
            )
        return out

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
        self.jobs.setdefault(job_id, {}).setdefault("unreadable_files", []).extend(files)

    def list_document_ids_for_replace(
        self, session_id, filename, *, source_type="document"
    ):
        return []

    def delete_superseded_documents(
        self, session_id, filename, keep_document_id, superseded_ids
    ):
        return 0


def _patch_pipeline(monkeypatch, *, tier_chunks, extract_result):
    from app.features.onboarding_rag import gap_check

    fake = FakeStore()
    monkeypatch.setattr(pipeline, "store", fake)
    monkeypatch.setattr(
        gap_check,
        "get_uploaded_section_ids",
        lambda session_id: {
            str(d["section_id"]).strip()
            for d in fake.list_documents(session_id)
            if d.get("section_id") and str(d["section_id"]).strip() in gap_check.REQUIRED_SECTIONS
        },
    )

    # No real embeddings / DB writes.
    async def fake_embed_texts(texts):
        return [[0.0] * 4 for _ in texts]

    monkeypatch.setattr(pipeline, "embed_texts", fake_embed_texts)
    monkeypatch.setattr(
        vector_store, "store_chunks", lambda *a, **k: len(a[2]) if len(a) > 2 else 0
    )
    monkeypatch.setattr(vector_store, "store_chunks_text_only", lambda *a, **k: 0)
    monkeypatch.setattr(vector_store, "all_chunks", lambda sid, limit=80: tier_chunks)
    monkeypatch.setattr(vector_store, "search", lambda sid, vec, k: tier_chunks)

    async def fake_extract_group(group_name, specs, chunks):
        return extract_result(group_name, specs, chunks)

    monkeypatch.setattr(pipeline, "extract_group", fake_extract_group)
    return fake


async def test_run_ingestion_small_tier_embeds_chunks(monkeypatch):
    from app.config import settings
    from app.features.onboarding_rag.embeddings import EmbeddingError

    monkeypatch.setattr(settings, "ONBOARDING_RAG_TIER_SMALL_TOKENS", 10_000_000)
    calls = {"store_chunks": 0, "text_only": 0}

    tier_chunks = [RetrievedChunk(1, 1, None, "note", "notes.txt", "context text", 0.0)]

    def extract_result(group_name, specs, chunks):
        first = specs[0]
        return {
            first.key: ExtractedField(value="grounded value", confidence=0.95, source_numbers=[1])
        }

    fake = _patch_pipeline(monkeypatch, tier_chunks=tier_chunks, extract_result=extract_result)

    def counting_store_chunks(*a, **k):
        calls["store_chunks"] += 1
        return 1

    def counting_text_only(*a, **k):
        calls["text_only"] += 1
        return 1

    monkeypatch.setattr(vector_store, "store_chunks", counting_store_chunks)
    monkeypatch.setattr(vector_store, "store_chunks_text_only", counting_text_only)

    sources = [
        pipeline.SourceInput(
            text="Some company context. " * 20, filename="notes.txt", source_type="note"
        )
    ]
    await pipeline.run_ingestion("job-small-embed", "sess-small-embed", sources)

    assert fake.jobs["job-small-embed"]["tier"] == "small"
    assert calls["store_chunks"] >= 1
    assert calls["text_only"] == 0

    async def fail_embed(texts):
        raise EmbeddingError("embed unavailable")

    monkeypatch.setattr(pipeline, "embed_texts", fail_embed)
    calls["store_chunks"] = 0
    calls["text_only"] = 0
    await pipeline.run_ingestion("job-small-fallback", "sess-small-fallback", sources)

    assert calls["text_only"] >= 1
    assert calls["store_chunks"] == 0
    assert fake.jobs["job-small-fallback"]["status"] == "completed"


async def test_run_ingestion_small_tier_fills_map(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "ONBOARDING_RAG_TIER_SMALL_TOKENS", 10_000_000)

    tier_chunks = [RetrievedChunk(1, 1, None, "note", "notes.txt", "context text", 0.0)]

    def extract_result(group_name, specs, chunks):
        # Fill the first field of each group with high confidence + a citation.
        first = specs[0]
        return {
            first.key: ExtractedField(value="grounded value", confidence=0.95, source_numbers=[1])
        }

    fake = _patch_pipeline(monkeypatch, tier_chunks=tier_chunks, extract_result=extract_result)

    sources = [
        pipeline.SourceInput(
            text="Some company context. " * 20, filename="notes.txt", source_type="note"
        )
    ]
    await pipeline.run_ingestion("job-small", "sess-small", sources)

    job = fake.jobs["job-small"]
    assert job["status"] == "completed"
    assert job["tier"] == "small"

    final = fake.maps["sess-small"]
    assert final["status"] == "completed"
    assert final["generated"] is True
    # One field per group, all auto_apply with sources.
    n_groups = len(field_registry.groups())
    assert len(final["fields"]) == n_groups
    for fv in final["fields"].values():
        assert fv["autofill"] == "auto_apply"
        assert fv["sources"], "expected a source citation"
    assert final.get("gap_report") is not None
    assert final["gap_report"]["overall"] in ("complete", "gaps_found")
    assert len(final["gap_report"]["sections"]) == 7


async def test_run_ingestion_medium_tier_embeds_and_retrieves(monkeypatch):
    from app.config import settings

    # Force medium/large path (tiny small threshold).
    monkeypatch.setattr(settings, "ONBOARDING_RAG_TIER_SMALL_TOKENS", 1)
    monkeypatch.setattr(settings, "ONBOARDING_RAG_TIER_MEDIUM_TOKENS", 10_000_000)

    tier_chunks = [RetrievedChunk(1, 2, None, "document", "deck.pdf", "context", 0.05)]
    calls = {"store_chunks": 0}

    def extract_result(group_name, specs, chunks):
        first = specs[0]
        # Low confidence -> suggest, not auto_apply
        return {first.key: ExtractedField(value="maybe value", confidence=0.6, source_numbers=[1])}

    fake = _patch_pipeline(monkeypatch, tier_chunks=tier_chunks, extract_result=extract_result)

    def counting_store_chunks(*a, **k):
        calls["store_chunks"] += 1
        return 1

    monkeypatch.setattr(vector_store, "store_chunks", counting_store_chunks)

    sources = [
        pipeline.SourceInput(
            text="Long document body. " * 50, filename="deck.txt", source_type="document"
        )
    ]
    await pipeline.run_ingestion("job-med", "sess-med", sources)

    job = fake.jobs["job-med"]
    assert job["status"] == "completed"
    assert job["tier"] in ("medium", "large")
    assert calls["store_chunks"] >= 1, "medium tier must embed + store chunks"

    for fv in fake.maps["sess-med"]["fields"].values():
        assert fv["autofill"] == "suggest"


async def test_run_ingestion_no_text_fails_gracefully(monkeypatch):
    fake = _patch_pipeline(monkeypatch, tier_chunks=[], extract_result=lambda *a: {})
    # Source with empty text -> no pages -> no docs.
    sources = [pipeline.SourceInput(text="   ", filename="empty.txt", source_type="note")]
    await pipeline.run_ingestion("job-empty", "sess-empty", sources)
    assert fake.jobs["job-empty"]["status"] == "failed"
    assert fake.maps["sess-empty"]["status"] == "failed"


async def test_refresh_single_field(monkeypatch):
    fake = FakeStore()
    monkeypatch.setattr(pipeline, "store", fake)

    async def fake_embed_query(text):
        return [0.0] * 4

    monkeypatch.setattr(pipeline, "embed_query", fake_embed_query)
    monkeypatch.setattr(
        vector_store,
        "search",
        lambda sid, vec, k: [RetrievedChunk(1, 5, None, "document", "deck.pdf", "ctx", 0.1)],
    )

    async def fake_extract_group(group_name, specs, chunks):
        return {specs[0].key: ExtractedField(value="refreshed", confidence=0.9, source_numbers=[1])}

    monkeypatch.setattr(pipeline, "extract_group", fake_extract_group)

    fv = await pipeline.refresh_single_field("sess-r", "company_setup.organization_name")
    assert fv is not None
    assert fv.value == "refreshed"
    assert "company_setup.organization_name" in fake.maps["sess-r"]["fields"]


async def test_refresh_unknown_field_returns_none():
    assert await pipeline.refresh_single_field("sess", "does.not_exist") is None


# ---------------------------------------------------------------------------
# API routes (endpoint functions called directly; store + background mocked)
# ---------------------------------------------------------------------------
def _upload(filename: str, data: bytes = b"x", content_type: str | None = None) -> UploadFile:
    headers = Headers({"content-type": content_type}) if content_type else None
    return UploadFile(file=io.BytesIO(data), filename=filename, headers=headers)


async def test_ingest_route_accepts_files_and_schedules_job(monkeypatch):
    monkeypatch.setattr(rag_routes.store, "create_job", lambda sid, **kw: "job-xyz")
    monkeypatch.setattr(rag_routes.store, "upsert_autofill_map", lambda *a, **k: None)
    monkeypatch.setattr(rag_routes.store, "reset_gap_email_delivery", lambda sid: None)

    scheduled = {}

    async def fake_run(job_id, session_id, sources):
        scheduled["job_id"] = job_id
        scheduled["n_sources"] = len(sources)

    monkeypatch.setattr(rag_routes, "run_ingestion", fake_run)

    bt = BackgroundTasks()
    resp = await rag_routes.ingest(
        bt,
        session_id="sess-1",
        notes="we sell CRM software",
        website_text=None,
        file_sections='{"brief.pdf": "company"}',
        files=[_upload("brief.pdf", b"%PDF-1.4 fake", "application/pdf")],
    )
    assert resp.session_id == "sess-1"
    assert resp.job_id == "job-xyz"
    assert "brief.pdf" in resp.accepted_files

    # Run the scheduled background task and verify it got file + notes (2 sources).
    await bt()
    assert scheduled["job_id"] == "job-xyz"
    assert scheduled["n_sources"] == 2


async def test_ingest_rejects_unsupported_file(monkeypatch):
    monkeypatch.setattr(rag_routes.store, "create_job", lambda sid, **kw: "j")
    monkeypatch.setattr(rag_routes.store, "upsert_autofill_map", lambda *a, **k: None)
    monkeypatch.setattr(rag_routes.store, "reset_gap_email_delivery", lambda sid: None)
    bt = BackgroundTasks()
    with pytest.raises(HTTPException) as ei:
        await rag_routes.ingest(
            bt,
            session_id="s",
            notes=None,
            website_text=None,
            file_sections='{"malware.exe": "company"}',
            files=[_upload("malware.exe", b"x", "application/octet-stream")],
        )
    assert ei.value.status_code == 400
    assert "Unsupported" in str(ei.value.detail)


async def test_ingest_requires_some_source(monkeypatch):
    monkeypatch.setattr(rag_routes.store, "create_job", lambda sid, **kw: "j")
    monkeypatch.setattr(rag_routes.store, "upsert_autofill_map", lambda *a, **k: None)
    monkeypatch.setattr(rag_routes.store, "reset_gap_email_delivery", lambda sid: None)
    bt = BackgroundTasks()
    with pytest.raises(HTTPException) as ei:
        await rag_routes.ingest(bt, session_id="s", notes=None, website_text=None, files=[])
    assert ei.value.status_code == 400


async def test_ingest_rejects_files_without_file_sections(monkeypatch):
    monkeypatch.setattr(rag_routes.store, "create_job", lambda sid, **kw: "j")
    monkeypatch.setattr(rag_routes.store, "upsert_autofill_map", lambda *a, **k: None)
    monkeypatch.setattr(rag_routes.store, "reset_gap_email_delivery", lambda sid: None)
    bt = BackgroundTasks()
    with pytest.raises(HTTPException) as ei:
        await rag_routes.ingest(
            bt,
            session_id="s",
            notes=None,
            website_text=None,
            files=[_upload("brief.pdf", b"%PDF-1.4 fake", "application/pdf")],
        )
    assert ei.value.status_code == 400
    assert "file_sections" in str(ei.value.detail)


async def test_ingest_section_notes_create_per_section_sources(monkeypatch):
    monkeypatch.setattr(rag_routes.store, "create_job", lambda sid, **kw: "job-notes")
    monkeypatch.setattr(rag_routes.store, "upsert_autofill_map", lambda *a, **k: None)
    monkeypatch.setattr(rag_routes.store, "reset_gap_email_delivery", lambda sid: None)

    scheduled = {}

    async def fake_run(job_id, session_id, sources):
        scheduled["sources"] = sources

    monkeypatch.setattr(rag_routes, "run_ingestion", fake_run)

    bt = BackgroundTasks()
    resp = await rag_routes.ingest(
        bt,
        session_id="sess-notes",
        notes=None,
        website_text=None,
        section_notes='{"icp": "We sell to mid-market SaaS"}',
        files=[],
    )
    assert resp.session_id == "sess-notes"
    await bt()
    sources = scheduled["sources"]
    assert len(sources) == 1
    assert sources[0].filename == "notes-icp.txt"
    assert sources[0].section_id == "icp"


def test_session_documents_requires_session_access(monkeypatch):
    class FakeUser:
        id = "user-1"

    monkeypatch.setattr(
        rag_routes,
        "_assert_rag_session_access",
        lambda user, sid: (_ for _ in ()).throw(HTTPException(status_code=403, detail="nope")),
    )
    with pytest.raises(HTTPException) as ei:
        rag_routes.session_documents(session_id="sess-secret", user=FakeUser())
    assert ei.value.status_code == 403


def test_status_route(monkeypatch):
    monkeypatch.setattr(
        rag_routes.store,
        "get_job",
        lambda jid: {
            "id": jid,
            "session_id": "s1",
            "status": "completed",
            "tier": "small",
            "progress": 100,
            "error": None,
            "stats": {"documents": 2},
        },
    )
    monkeypatch.setattr(
        rag_routes.store,
        "list_documents",
        lambda sid: [
            {
                "filename": "a.pdf",
                "source_type": "document",
                "num_pages": 3,
                "char_count": 1000,
                "extraction_backend": "basic",
            }
        ],
    )
    resp = rag_routes.job_status("job-1")
    assert resp.status == "completed"
    assert resp.progress == 100
    assert resp.documents[0].filename == "a.pdf"


def test_status_route_404(monkeypatch):
    monkeypatch.setattr(rag_routes.store, "get_job", lambda jid: None)
    with pytest.raises(HTTPException) as ei:
        rag_routes.job_status("missing")
    assert ei.value.status_code == 404


def test_autofill_map_route_includes_gap_report(monkeypatch):
    gap = {
        "session_id": "s1",
        "job_id": "j",
        "evaluated_at": "2026-01-01T00:00:00+00:00",
        "overall": "gaps_found",
        "sections": [
            {
                "section_id": "icp",
                "label": "Ideal Customer Profile",
                "status": "incomplete",
                "missing_fields": [],
            }
        ],
    }
    monkeypatch.setattr(
        rag_routes.store,
        "get_autofill_map",
        lambda sid: {
            "session_id": sid,
            "job_id": "j",
            "status": "completed",
            "fields": {},
            "generated_at": None,
            "gap_report": gap,
        },
    )
    resp = rag_routes.autofill_map(session_id="s1")
    assert resp.gap_report is not None
    assert resp.gap_report.overall == "gaps_found"
    assert resp.gap_report.sections[0].missing_fields == []


def test_gap_report_route(monkeypatch):
    gap = {
        "session_id": "s1",
        "job_id": "j",
        "evaluated_at": "2026-01-01T00:00:00+00:00",
        "overall": "complete",
        "sections": [],
    }
    monkeypatch.setattr(
        rag_routes.store,
        "get_autofill_map",
        lambda sid: {"gap_report": gap},
    )
    resp = rag_routes.gap_report(session_id="s1")
    assert resp.overall == "complete"


def test_gap_report_route_404(monkeypatch):
    monkeypatch.setattr(rag_routes.store, "get_autofill_map", lambda sid: None)
    with pytest.raises(HTTPException) as ei:
        rag_routes.gap_report(session_id="missing")
    assert ei.value.status_code == 404


def test_autofill_map_route(monkeypatch):
    field = {
        "field_key": "icp.ideal_customer_profile",
        "step_key": "icp",
        "question_key": "ideal_customer_profile",
        "group": "icp",
        "value": "VP Sales at SaaS companies",
        "confidence": 0.9,
        "autofill": "auto_apply",
        "sources": [{"filename": "deck.pdf", "page": 4, "source_type": "document"}],
    }
    monkeypatch.setattr(
        rag_routes.store,
        "get_autofill_map",
        lambda sid: {
            "session_id": sid,
            "job_id": "j",
            "status": "completed",
            "fields": {"icp.ideal_customer_profile": field},
            "generated_at": None,
        },
    )
    resp = rag_routes.autofill_map(session_id="s1")
    assert resp.status == "completed"
    assert resp.fields["icp.ideal_customer_profile"].value == "VP Sales at SaaS companies"
    assert resp.fields["icp.ideal_customer_profile"].sources[0].page == 4


def test_autofill_map_route_pending_when_missing(monkeypatch):
    monkeypatch.setattr(rag_routes.store, "get_autofill_map", lambda sid: None)
    resp = rag_routes.autofill_map(session_id="new")
    assert resp.status == "pending"
    assert resp.fields == {}


async def test_refresh_field_route(monkeypatch):
    from app.features.onboarding_rag.schemas import AutofillFieldValue

    async def fake_refresh(session_id, field_key):
        return AutofillFieldValue(
            field_key=field_key,
            step_key="icp",
            question_key="ideal_customer_profile",
            group="icp",
            value="refreshed",
            confidence=0.9,
            autofill="auto_apply",
            sources=[],
        )

    monkeypatch.setattr(rag_routes, "refresh_single_field", fake_refresh)
    from app.features.onboarding_rag.schemas import RefreshFieldRequest

    resp = await rag_routes.refresh_field(
        RefreshFieldRequest(session_id="s", field_key="icp.ideal_customer_profile")
    )
    assert resp.value == "refreshed"


async def test_refresh_field_route_404(monkeypatch):
    async def fake_refresh(session_id, field_key):
        return None

    monkeypatch.setattr(rag_routes, "refresh_single_field", fake_refresh)
    from app.features.onboarding_rag.schemas import RefreshFieldRequest

    with pytest.raises(HTTPException) as ei:
        await rag_routes.refresh_field(RefreshFieldRequest(session_id="s", field_key="x.y"))
    assert ei.value.status_code == 404
