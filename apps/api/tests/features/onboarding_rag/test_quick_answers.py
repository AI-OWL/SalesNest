"""Phase 4: structured quick answers become dated, citable sources like notes."""

from __future__ import annotations

import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import pytest
from fastapi import BackgroundTasks, HTTPException

from app.features.onboarding_rag import routes as rag_routes
from app.features.onboarding_rag.conflict_check import detect_field_conflict
from app.features.onboarding_rag.extractor_llm import ExtractedAlternative, ExtractedField
from app.features.onboarding_rag.field_registry import FIELD_BY_KEY
from app.features.onboarding_rag.gap_check import REQUIRED_SECTIONS
from app.features.onboarding_rag.quick_answers import (
    QUICK_ANSWER_MAX_WORDS,
    QUICK_ANSWER_PROMPTS,
    QUICK_ANSWER_SOURCE_TYPE,
    QuickAnswerError,
    parse_quick_answers,
    quick_answer_source_kwargs,
)
from app.features.onboarding_rag.vector_store import RetrievedChunk


def _qa(*pairs):
    return json.dumps([{"prompt_id": p, "answer": a} for p, a in pairs])


def test_registry_has_two_or_three_prompts_per_topic():
    counts = Counter(p.section_id for p in QUICK_ANSWER_PROMPTS)
    for section in REQUIRED_SECTIONS:
        if section == "anything-else":
            assert counts[section] == 0
            continue
        assert 2 <= counts[section] <= 3, section
    assert len({p.prompt_id for p in QUICK_ANSWER_PROMPTS}) == len(QUICK_ANSWER_PROMPTS)


def test_source_type_fits_the_documents_column():
    migration = Path(__file__).resolve().parents[3] / "migrations" / "onboarding_rag.sql"
    widths = {int(w) for w in re.findall(r"source_type VARCHAR\((\d+)\)", migration.read_text())}
    assert widths and len(QUICK_ANSWER_SOURCE_TYPE) <= min(widths)


def test_parse_keeps_answers_drops_blanks_and_normalizes_whitespace():
    out = parse_quick_answers(
        _qa(("objections-pushback", "  Buyers say\n\nsetup takes too long  "), ("icp-buyer", "   "))
    )
    assert [(p.prompt_id, a) for p, a in out] == [
        ("objections-pushback", "Buyers say setup takes too long")
    ]


@pytest.mark.parametrize(
    "raw, message",
    [
        ("not json", "Invalid"),
        ('{"prompt_id": "x"}', "must be a list"),
        ('["text"]', "object"),
        (_qa(("made-up", "x")), "Unknown"),
        (_qa(("icp-buyer", "a"), ("icp-buyer", "b")), "Duplicate"),
        (_qa(("icp-buyer", "word " * (QUICK_ANSWER_MAX_WORDS + 1))), "over 80 words"),
        (_qa(("icp-buyer", "x" * 801)), "over 80 words"),
    ],
)
def test_parse_rejects_bad_input_loudly(raw, message):
    with pytest.raises(QuickAnswerError, match=message):
        parse_quick_answers(raw)


def test_exactly_the_word_limit_is_accepted():
    out = parse_quick_answers(_qa(("icp-buyer", " ".join(["w"] * QUICK_ANSWER_MAX_WORDS))))
    assert len(out) == 1


def test_sources_are_tagged_with_topic_prompt_and_submission_date():
    at = datetime(2026, 10, 6, tzinfo=timezone.utc)
    [kw] = quick_answer_source_kwargs(
        parse_quick_answers(_qa(("product-pricing-now", "$129/mo per seat"))), at
    )
    assert kw["source_type"] == QUICK_ANSWER_SOURCE_TYPE
    assert kw["section_id"] == "product"
    assert kw["filename"] == "quick-answer-product-pricing-now.txt"
    assert kw["document_date"] == at
    assert "How do you price it today" in kw["text"] and "$129/mo per seat" in kw["text"]


def _stub_store(monkeypatch, scheduled):
    monkeypatch.setattr(rag_routes.store, "create_job", lambda sid, **kw: "job-qa")
    monkeypatch.setattr(rag_routes.store, "upsert_autofill_map", lambda *a, **k: None)
    monkeypatch.setattr(rag_routes.store, "get_autofill_map", lambda sid: None)
    monkeypatch.setattr(rag_routes.store, "reset_gap_email_delivery", lambda sid: None)

    async def fake_run(job_id, session_id, sources):
        scheduled["sources"] = sources

    monkeypatch.setattr(rag_routes, "run_ingestion", fake_run)


async def test_ingest_accepts_quick_answers_alone_as_sources(monkeypatch):
    scheduled = {}
    _stub_store(monkeypatch, scheduled)
    bt = BackgroundTasks()
    await rag_routes.ingest(
        bt,
        session_id="sess-qa",
        notes=None,
        website_text=None,
        section_notes=None,
        quick_answers=_qa(
            ("objections-pushback", "Security review takes months"), ("icp-buyer", "VP Sales signs")
        ),
        files=[],
    )
    await bt()
    sources = scheduled["sources"]
    assert [s.source_type for s in sources] == [QUICK_ANSWER_SOURCE_TYPE] * 2
    assert {s.section_id for s in sources} == {"objections", "icp"}
    assert all(s.document_date is not None for s in sources)


async def test_ingest_rejects_invalid_quick_answers_before_starting_a_job(monkeypatch):
    scheduled = {}
    _stub_store(monkeypatch, scheduled)
    with pytest.raises(HTTPException) as ei:
        await rag_routes.ingest(
            BackgroundTasks(),
            session_id="s",
            notes="something",
            website_text=None,
            section_notes=None,
            quick_answers=_qa(("nope", "x")),
            files=[],
        )
    assert ei.value.status_code == 400
    assert "sources" not in scheduled


def test_quick_answer_can_conflict_with_a_document():
    spec = FIELD_BY_KEY["products.pricing_model"]
    deck = RetrievedChunk(1, 3, None, "document", "pricing-deck.pdf", "Plans from $99/mo", 0.1)
    answer = RetrievedChunk(
        2,
        None,
        None,
        QUICK_ANSWER_SOURCE_TYPE,
        "quick-answer-product-pricing-now.txt",
        "$129/mo",
        0.2,
    )
    ext = ExtractedField("$99/mo", 0.95, [1], [ExtractedAlternative("$129/mo", [2], 0.9)])
    cands = detect_field_conflict(spec, ext, {1: deck, 2: answer})
    assert cands is not None
    assert cands[1].sources[0].source_type == QUICK_ANSWER_SOURCE_TYPE


def test_frontend_prompt_ids_match_backend_registry():
    ts_path = (
        Path(__file__).resolve().parents[5]
        / "frontend/src/features/onboarding/teamDocumentUploadSections.ts"
    )
    if not ts_path.is_file():
        pytest.skip("frontend source not present")
    source = ts_path.read_text(encoding="utf-8")
    frontend = dict(re.findall(r"promptId:\s*'([a-z0-9-]+)',\s*question:\s*\"([^\"]+)\"", source))
    assert frontend == {p.prompt_id: p.question for p in QUICK_ANSWER_PROMPTS}
