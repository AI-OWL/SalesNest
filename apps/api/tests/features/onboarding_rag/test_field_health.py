"""
Company Information hardening, phase 1: freshness, confidence, document dates, and the
visible unreadable-file state. DB, LLM and Docling are mocked.
"""

from __future__ import annotations

import io
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi import HTTPException
from starlette.background import BackgroundTasks
from starlette.datastructures import Headers, UploadFile

from app.features.onboarding_rag import extraction, field_meta, gap_check, pipeline
from app.features.onboarding_rag import routes as rag_routes
from app.features.onboarding_rag.extractor_llm import ExtractedField
from app.features.onboarding_rag.field_registry import FIELD_BY_KEY, FIELD_SPECS, freshness_topic
from app.features.onboarding_rag.freshness_check import (
    STALENESS_THRESHOLDS_DAYS,
    FieldFreshnessInput,
    FreshnessFlag,
    compute_freshness_flag,
    summarize_field_health,
)
from app.features.onboarding_rag.vector_store import RetrievedChunk

NOW = datetime(2026, 10, 6, 12, 0, tzinfo=timezone.utc)
VALID_TOPICS = set(STALENESS_THRESHOLDS_DAYS) | {"general"}


def _field(topic: str, age_days, *, flagged: bool = False, confidence: float = 0.9):
    return FieldFreshnessInput(
        field_key=f"k.{topic}",
        topic=topic,
        confidence=confidence,
        source_document_date=None if age_days is None else NOW - timedelta(days=age_days),
        flagged_outdated_at=NOW if flagged else None,
    )


# ---------------------------------------------------------------------------
# Freshness formula
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "topic,limit",
    [
        ("pricing", 180),
        ("objections", 270),
        ("competitors", 270),
        ("sales_process", 365),
        ("team_and_training", 365),
        ("company", 540),
        ("general", 365),
    ],
)
def test_threshold_is_inclusive_at_the_limit_and_stale_one_day_after(topic, limit):
    assert compute_freshness_flag(_field(topic, limit), NOW) == FreshnessFlag.FRESH
    assert compute_freshness_flag(_field(topic, limit + 1), NOW) == FreshnessFlag.LIKELY_STALE


def test_missing_source_date_is_unknown_not_fresh():
    assert compute_freshness_flag(_field("pricing", None), NOW) == FreshnessFlag.UNKNOWN_AGE


def test_manual_flag_overrides_a_fresh_computed_age():
    fresh_but_flagged = _field("company", 1, flagged=True)
    assert compute_freshness_flag(fresh_but_flagged, NOW) == FreshnessFlag.MANUALLY_FLAGGED


def test_naive_datetimes_are_treated_as_utc():
    naive = FieldFreshnessInput(
        field_key="k",
        topic="pricing",
        confidence=1.0,
        source_document_date=(NOW - timedelta(days=10)).replace(tzinfo=None),
    )
    assert compute_freshness_flag(naive, NOW.replace(tzinfo=None)) == FreshnessFlag.FRESH


def test_summary_counts_and_percentages():
    items = [
        _field("pricing", 10, confidence=1.0),  # fresh
        _field("pricing", 400, confidence=0.5),  # stale
        _field("company", None, confidence=0.6),  # unknown
        _field("company", 5, flagged=True, confidence=0.9),  # flagged
    ]
    summary = summarize_field_health(items, NOW)
    assert summary["fields_evaluated"] == 4
    assert summary["freshness_counts"] == {
        "fresh": 1,
        "unknown_age": 1,
        "likely_stale": 1,
        "manually_flagged": 1,
    }
    assert summary["freshness_pct"] == 25
    assert summary["confidence_avg"] == 75  # (1.0 + 0.5 + 0.6 + 0.9) / 4


def test_summary_of_no_fields_reports_none_not_zero():
    summary = summarize_field_health([], NOW)
    assert summary["freshness_pct"] is None
    assert summary["confidence_avg"] is None


def test_every_registry_field_maps_to_a_known_topic():
    for spec in FIELD_SPECS:
        assert freshness_topic(spec.key) in VALID_TOPICS, spec.key


def test_pricing_like_fields_use_the_strict_pricing_window():
    for key in ("products.deal_economics", "products.pricing_model", "sales_process.acv_deal_size"):
        assert freshness_topic(key) == "pricing"
    assert freshness_topic("icp.common_objections") == "objections"
    assert freshness_topic("products.top_competitors") == "competitors"
    assert freshness_topic("company_setup.organization_name") == "company"


def test_review_screen_rag_field_keys_exist_in_the_registry():
    """Guards the frontend review rows against drifting from the backend field keys."""
    import re

    ts_path = (
        Path(__file__).resolve().parents[5]
        / "frontend/src/features/onboarding/teamDnaReviewFields.ts"
    )
    if not ts_path.is_file():
        pytest.skip("frontend source not present")
    source = ts_path.read_text(encoding="utf-8")
    blocks = re.findall(r"ragFieldKeys:\s*\[([^\]]*)\]", source)
    assert len(blocks) >= 15, "expected ragFieldKeys on every review field definition"
    keys = [k for block in blocks for k in re.findall(r"'([^']+)'", block)]
    unknown = sorted(set(keys) - set(FIELD_BY_KEY))
    assert unknown == []


def test_frontend_flagging_maps_point_at_registry_fields():
    import re
    from pathlib import Path

    ts_path = (
        Path(__file__).resolve().parents[5]
        / "frontend/src/features/company-information/fieldFlagging.ts"
    )
    if not ts_path.is_file():
        pytest.skip("frontend source not present")
    source = ts_path.read_text(encoding="utf-8")
    targets = re.findall(r":\s*'([a-z_]+\.[a-z_]+)'", source)
    assert len(targets) >= 25
    assert sorted(set(targets) - set(FIELD_BY_KEY)) == []


# ---------------------------------------------------------------------------
# Field source date (conservative: any undated cited source => unknown)
# ---------------------------------------------------------------------------
def test_field_source_date_uses_oldest_cited_source():
    old, new = NOW - timedelta(days=300), NOW - timedelta(days=3)
    assert pipeline.field_source_date([new, old]) == old


def test_field_source_date_unknown_when_any_cited_source_undated():
    assert pipeline.field_source_date([NOW, None]) is None
    assert pipeline.field_source_date([]) is None


def test_build_field_value_records_dates_and_topic():
    spec = FIELD_BY_KEY["products.pricing_model"]
    deck_date = NOW - timedelta(days=200)
    chunk = RetrievedChunk(1, 1, 3, "document", "pricing-deck.pdf", "Per seat", 0.0)
    fv = pipeline._build_field_value(
        spec,
        ExtractedField(value="Per seat", confidence=0.9, source_numbers=[1]),
        {1: chunk},
        {"pricing-deck.pdf": deck_date},
        NOW,
    )
    assert fv.source_document_date == deck_date.isoformat()
    assert fv.extracted_at == NOW.isoformat()
    assert fv.freshness_topic == "pricing"
    assert fv.sources[0].document_date == deck_date.isoformat()
    # Confidence gate unchanged: 0.9 >= 0.78 default threshold.
    assert fv.autofill == "auto_apply"


# ---------------------------------------------------------------------------
# Gap report: health is reported, but never changes the completeness gate
# ---------------------------------------------------------------------------
def _stale_fields():
    old = (NOW - timedelta(days=2000)).isoformat()
    return {
        "products.pricing_model": {
            "value": "Per seat",
            "confidence": 0.3,
            "source_document_date": old,
        },
        "icp.common_objections": {"value": ["Too pricey"], "confidence": 0.2},
    }


def test_stale_low_confidence_fields_do_not_block_a_complete_profile(monkeypatch):
    monkeypatch.setattr(
        gap_check, "get_uploaded_section_ids", lambda sid: set(gap_check.REQUIRED_SECTIONS)
    )
    monkeypatch.setattr(gap_check, "_resolve_organization_id", lambda sid, org_id=None: None)

    without_fields = gap_check.evaluate_gap_report("s", "j")
    with_stale = gap_check.evaluate_gap_report("s", "j", _stale_fields())

    assert without_fields["overall"] == with_stale["overall"] == "complete"
    assert without_fields["dna_pct"] == with_stale["dna_pct"]
    assert without_fields["health"] is None
    health = with_stale["health"]
    assert health["fields_evaluated"] == 2
    assert health["freshness_pct"] == 0
    assert health["freshness_counts"]["likely_stale"] == 1
    assert health["freshness_counts"]["unknown_age"] == 1
    assert health["confidence_avg"] == 25


def test_fresh_fields_do_not_rescue_an_incomplete_profile(monkeypatch):
    monkeypatch.setattr(gap_check, "get_uploaded_section_ids", lambda sid: set())
    monkeypatch.setattr(gap_check, "_resolve_organization_id", lambda sid, org_id=None: None)
    fresh = {
        "products.pricing_model": {
            "value": "Per seat",
            "confidence": 1.0,
            "source_document_date": NOW.isoformat(),
        }
    }
    report = gap_check.evaluate_gap_report("s", "j", fresh)
    assert report["overall"] == "gaps_found"


def test_empty_values_are_excluded_from_health():
    health = gap_check.compute_field_health(
        {"a.b": {"value": "", "confidence": 1.0}, "c.d": {"value": [], "confidence": 1.0}}
    )
    assert health["fields_evaluated"] == 0


# ---------------------------------------------------------------------------
# Document dates from file metadata
# ---------------------------------------------------------------------------
def test_docx_core_modified_date_is_read(tmp_path: Path):
    import docx

    when = datetime(2025, 3, 14, 9, 30, tzinfo=timezone.utc)
    d = docx.Document()
    d.add_paragraph("Pricing is $99 per seat.")
    d.core_properties.modified = when.replace(tzinfo=None)
    path = tmp_path / "pricing.docx"
    d.save(path)
    assert extraction.read_document_date(path) == when


def test_pdf_mod_date_is_read(tmp_path: Path):
    from pypdf import PdfWriter

    writer = PdfWriter()
    writer.add_blank_page(width=72, height=72)
    writer.add_metadata({"/ModDate": "D:20250601120000Z"})
    path = tmp_path / "deck.pdf"
    with path.open("wb") as fh:
        writer.write(fh)
    assert extraction.read_document_date(path) == datetime(2025, 6, 1, 12, 0, tzinfo=timezone.utc)


def test_implausible_metadata_dates_are_discarded(tmp_path: Path):
    import docx

    d = docx.Document()
    d.core_properties.modified = datetime(1980, 1, 1)
    d.core_properties.created = datetime(1980, 1, 1)
    path = tmp_path / "old-template.docx"
    d.save(path)
    assert extraction.read_document_date(path) is None
    assert extraction._plausible_date(datetime.now(timezone.utc) + timedelta(days=30)) is None


def test_undated_formats_and_corrupt_files_return_none(tmp_path: Path):
    bad = tmp_path / "broken.docx"
    bad.write_bytes(b"not a zip")
    assert extraction.read_document_date(bad) is None
    txt = tmp_path / "notes.txt"
    txt.write_text("hi")
    assert extraction.read_document_date(txt) is None


# ---------------------------------------------------------------------------
# Docling availability
# ---------------------------------------------------------------------------
def test_docling_unavailable_when_backend_forced_basic(monkeypatch, tmp_path):
    from app.config import settings

    monkeypatch.setattr(settings, "ONBOARDING_RAG_EXTRACTION_BACKEND", "basic")
    monkeypatch.setattr(settings, "DOCLING_PROJECT_DIR", str(tmp_path))
    assert extraction.docling_is_available() is False


def test_docling_unavailable_when_project_dir_missing(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "ONBOARDING_RAG_EXTRACTION_BACKEND", "auto")
    monkeypatch.setattr(settings, "DOCLING_PROJECT_DIR", "/definitely/not/here")
    assert extraction.docling_is_available() is False


def test_docling_available_with_valid_project_dir(monkeypatch, tmp_path):
    from app.config import settings

    monkeypatch.setattr(settings, "ONBOARDING_RAG_EXTRACTION_BACKEND", "auto")
    monkeypatch.setattr(settings, "DOCLING_PROJECT_DIR", str(tmp_path))
    assert extraction.docling_is_available() is True


# ---------------------------------------------------------------------------
# Ingest route: unreadable files are named, not silently accepted
# ---------------------------------------------------------------------------
def _upload(filename: str, data: bytes = b"x", content_type: str = "application/octet-stream"):
    return UploadFile(
        file=io.BytesIO(data), filename=filename, headers=Headers({"content-type": content_type})
    )


@pytest.fixture()
def ingest_stubs(monkeypatch):
    captured = {}

    def fake_create_job(sid, unreadable_files=None):
        captured["job_unreadable"] = unreadable_files
        return "job-u"

    async def fake_run(job_id, session_id, sources):
        captured["sources"] = sources

    monkeypatch.setattr(rag_routes.store, "create_job", fake_create_job)
    monkeypatch.setattr(rag_routes.store, "upsert_autofill_map", lambda *a, **k: None)
    monkeypatch.setattr(rag_routes.store, "get_autofill_map", lambda sid: None)
    monkeypatch.setattr(rag_routes.store, "reset_gap_email_delivery", lambda sid: None)
    monkeypatch.setattr(rag_routes, "run_ingestion", fake_run)
    monkeypatch.setattr(rag_routes, "docling_is_available", lambda: False)
    return captured


async def test_docling_only_files_are_listed_by_name_and_never_ingested(ingest_stubs):
    bt = BackgroundTasks()
    resp = await rag_routes.ingest(
        bt,
        session_id="s",
        notes=None,
        website_text=None,
        file_sections='{"brief.pdf": "company", "deck.pptx": "product", "prices.xlsx": "product"}',
        section_notes=None,
        files=[
            _upload("brief.pdf", b"%PDF-1.4 fake", "application/pdf"),
            _upload("deck.pptx"),
            _upload("prices.xlsx"),
        ],
    )
    await bt()
    assert resp.accepted_files == ["brief.pdf"]
    names = [u.filename for u in resp.unreadable_files]
    assert names == ["deck.pptx", "prices.xlsx"]
    assert all(u.status == "unreadable_environment" for u in resp.unreadable_files)
    assert resp.unreadable_files[0].section_id == "product"
    assert ".pptx files need an additional reader" in resp.unreadable_files[0].reason
    assert [s.filename for s in ingest_stubs["sources"]] == ["brief.pdf"]
    assert [u["filename"] for u in ingest_stubs["job_unreadable"]] == names


async def test_only_unreadable_files_returns_422_with_file_names(ingest_stubs):
    with pytest.raises(HTTPException) as ei:
        await rag_routes.ingest(
            BackgroundTasks(),
            session_id="s",
            notes=None,
            website_text=None,
            file_sections='{"deck.pptx": "product"}',
            section_notes=None,
            files=[_upload("deck.pptx")],
        )
    assert ei.value.status_code == 422
    assert [u["filename"] for u in ei.value.detail["unreadable_files"]] == ["deck.pptx"]


async def test_admin_notes_are_dated_at_submission(ingest_stubs):
    before = datetime.now(timezone.utc)
    await_bt = BackgroundTasks()
    await rag_routes.ingest(
        await_bt,
        session_id="s",
        notes="general notes",
        website_text="scraped site",
        file_sections=None,
        section_notes='{"objections": "Buyers say we are too pricey"}',
        files=[],
    )
    await await_bt()
    by_name = {s.filename: s for s in ingest_stubs["sources"]}
    assert by_name["website.txt"].document_date is None
    for name in ("notes.txt", "notes-objections.txt"):
        assert by_name[name].document_date is not None
        assert by_name[name].document_date >= before


# ---------------------------------------------------------------------------
# Pipeline: runtime read failures are recorded per file
# ---------------------------------------------------------------------------
async def test_files_that_produce_no_text_are_recorded_as_read_failed(monkeypatch, tmp_path):
    broken = tmp_path / "scan.pdf"
    broken.write_bytes(b"%PDF-1.4 not really")
    monkeypatch.setattr(pipeline, "extract_document", lambda path: None)

    docs, failed = await pipeline._extract_all(
        [
            pipeline.SourceInput(path=str(broken), filename="scan.pdf", section_id="product"),
            pipeline.SourceInput(text="real notes", filename="notes.txt", source_type="note"),
        ]
    )
    assert [d.filename for d in docs] == ["notes.txt"]
    assert failed == [
        {
            "filename": "scan.pdf",
            "section_id": "product",
            "status": "read_failed",
            "reason": "We couldn't pull any text from this file.",
        }
    ]


def test_job_status_exposes_unreadable_files(monkeypatch):
    monkeypatch.setattr(
        rag_routes.store,
        "get_job",
        lambda job_id: {
            "id": job_id,
            "session_id": "s",
            "status": "completed",
            "progress": 100,
            "stats": {},
            "unreadable_files": [
                {
                    "filename": "deck.pptx",
                    "section_id": "product",
                    "status": "unreadable_environment",
                    "reason": "r",
                },
                {"filename": "garbage-entry"},
            ],
        },
    )
    monkeypatch.setattr(rag_routes.store, "list_documents", lambda sid: [])
    resp = rag_routes.job_status("job-1")
    assert [u.filename for u in resp.unreadable_files] == ["deck.pptx"]


# ---------------------------------------------------------------------------
# Org field metadata: provenance refresh never touches human flags
# ---------------------------------------------------------------------------
def test_field_meta_rows_skip_unknown_keys_and_empty_values():
    import uuid

    org = uuid.uuid4()
    assert field_meta._row_params(org, "not.a_field", {"value": "x"}, None) is None
    assert field_meta._row_params(org, "products.pricing_model", {"value": ""}, None) is None
    row = field_meta._row_params(
        org, "products.pricing_model", {"value": "Per seat", "confidence": 7}, "sess"
    )
    assert row["topic"] == "pricing"
    assert row["confidence"] == 1.0  # clamped to the CHECK constraint range
    assert row["source_document_date"] is None


def test_field_meta_upsert_never_writes_flag_columns_or_overrides_humans():
    sql = str(field_meta._UPSERT_SQL)
    update_clause = sql.split("DO UPDATE SET", 1)[1]
    assert "flagged_outdated" not in update_clause
    assert "WHERE company_information_field_meta.value_source = 'extraction'" in sql


def test_field_meta_upsert_is_a_single_batched_statement():
    import uuid

    calls = []

    class FakeDb:
        def execute(self, stmt, params):
            calls.append(params)

    n = field_meta.upsert_org_field_meta(
        FakeDb(),
        uuid.uuid4(),
        {
            "products.pricing_model": {"value": "Per seat", "confidence": 0.9},
            "icp.pain_points": {"value": ["Slow ramp"], "confidence": 0.8},
            "bogus.key": {"value": "x"},
        },
    )
    assert n == 2
    assert len(calls) == 1 and len(calls[0]) == 2
