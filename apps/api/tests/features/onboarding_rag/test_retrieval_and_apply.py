"""Retrieval recall and DNA fill — the checks that catch re-asked onboarding questions."""

from __future__ import annotations

from types import SimpleNamespace

from app.features.onboarding_rag.apply_to_dna import (
    apply_autofill_to_dna_row,
    attach_rag_documents_to_source_files,
    autofill_text,
    enrich_complete_team_fields,
)
from app.features.onboarding_rag.retrieval import (
    keyword_score,
    rank_chunks_for_queries,
    recall_at_k,
)
from app.features.onboarding_rag.vector_store import RetrievedChunk

PLAYBOOK = [
    RetrievedChunk(
        0, 1, "Company", "document", "playbook.pdf", "Acme Health sells clinic software.", 0.0
    ),
    RetrievedChunk(
        1,
        2,
        "Product",
        "document",
        "playbook.pdf",
        "The core product is a scheduling suite for clinics.",
        0.0,
    ),
    RetrievedChunk(
        2,
        18,
        "Objections",
        "document",
        "playbook.pdf",
        "Common sales objections: price is too high, and we already use spreadsheets. Rebuttal: show payback in 90 days.",
        0.0,
    ),
    RetrievedChunk(
        3,
        22,
        "Sales process",
        "document",
        "playbook.pdf",
        "Sales motion is outbound enterprise. Sales cycle length is 45 days. Pricing model is per clinic per month.",
        0.0,
    ),
]


def test_keyword_rank_finds_late_page_objections():
    ranked = rank_chunks_for_queries(
        PLAYBOOK,
        ["common sales objections and rebuttals"],
        limit=2,
    )
    texts = [chunk.content_text for chunk in ranked]
    assert recall_at_k(texts, "price is too high") == 1.0
    assert ranked[0].page_no == 18


def test_prefix_window_misses_late_objections_ranked_window_hits():
    """The old small-tier path kept the first chunks and dropped page 18."""
    prefix = [chunk.content_text for chunk in PLAYBOOK[:2]]
    ranked = rank_chunks_for_queries(
        PLAYBOOK,
        ["common sales objections", "pricing model sales cycle"],
        limit=3,
    )
    ranked_texts = [chunk.content_text for chunk in ranked]
    assert recall_at_k(prefix, "spreadsheets") == 0.0
    assert recall_at_k(ranked_texts, "spreadsheets") == 1.0
    assert recall_at_k(ranked_texts, "per clinic per month") == 1.0


def test_keyword_score_prefers_matching_passage():
    query = "pricing model subscription"
    assert keyword_score(query, PLAYBOOK[3].content_text) > keyword_score(
        query, PLAYBOOK[0].content_text
    )


def test_enrich_fills_empty_blocks_and_keeps_typed_answers():
    fields = {
        "icp.common_objections": {
            "value": ["price is too high", "we already use spreadsheets"],
            "autofill": "auto_apply",
        },
        "products.pricing_model": {"value": "per clinic per month", "autofill": "suggest"},
        "products.core_product_service": {
            "value": "scheduling suite for clinics",
            "autofill": "auto_apply",
        },
        "company_setup.organization_name": {"value": "Acme Health", "autofill": "auto_apply"},
    }
    enriched = enrich_complete_team_fields(
        organization_name="My Company",
        industry="General",
        what_selling="Product or service (to be refined from uploaded documents)",
        company_identity={},
        what_you_sell_block={"pricing_model": "typed by admin"},
        icp_block={},
        great_looks_block={},
        culture_block={},
        sales_team_block={},
        sales_process_block={},
        fields=fields,
    )
    assert enriched["organization_name"] == "Acme Health"
    assert "scheduling suite" in enriched["what_selling"]
    assert "price is too high" in enriched["icp_block"]["common_objections"]
    # A human-typed value wins over the document extract.
    assert enriched["what_you_sell_block"]["pricing_model"] == "typed by admin"


def test_enrich_copies_additional_notes_from_documents():
    fields = {
        "company_setup.additional_notes": {
            "value": "Fleet deals need a manager before any discount.",
            "autofill": "auto_apply",
        },
        "sales_process.scripts_and_closing": {
            "value": "Close by booking the delivery appointment.",
            "autofill": "auto_apply",
        },
    }
    enriched = enrich_complete_team_fields(
        organization_name="Northline Auto Group",
        industry="Automotive",
        what_selling="Vehicles",
        company_identity={},
        what_you_sell_block={},
        icp_block={},
        great_looks_block={},
        culture_block={},
        sales_team_block={},
        sales_process_block={},
        fields=fields,
    )
    assert "delivery appointment" in enriched["sales_process_block"]["scripts_and_closing"]
    assert "Fleet deals" in enriched["onboarding_closing_notes"]

    row = SimpleNamespace(ai_insights={})
    assert apply_autofill_to_dna_row(row, fields) is True
    blocks = row.ai_insights["team_onboarding_blocks"]
    assert "delivery appointment" in blocks["sales_process_block"]["scripts_and_closing"]
    assert "Fleet deals" in row.ai_insights["onboarding_closing_notes"]


def test_conflict_fields_are_not_written_into_dna():
    fields = {
        "products.pricing_model": {"value": "$99", "autofill": "conflict"},
    }
    assert autofill_text(fields, "products.pricing_model") == ""


def test_source_files_record_uploaded_pdf():
    row = SimpleNamespace(source_files=[])
    changed = attach_rag_documents_to_source_files(
        row,
        [
            {
                "id": "doc-1",
                "filename": "playbook.pdf",
                "source_type": "document",
                "num_pages": 24,
            },
            {"id": "n-1", "filename": "notes.txt", "source_type": "note", "num_pages": 1},
        ],
    )
    assert changed is True
    assert row.source_files[0]["name"] == "playbook.pdf"
    assert row.source_files[0]["type"] == "pdf"
    assert len(row.source_files) == 1


def test_eval_scores_report_recall():
    ranked = rank_chunks_for_queries(PLAYBOOK, ["sales cycle length pricing model"], limit=2)
    recall = recall_at_k([c.content_text for c in ranked], "45 days")
    # Printed so a local eval run shows the retrieval score next to the assertion.
    print(f"onboarding_rag retrieval recall@2 sales-cycle = {recall:.2f}")
    assert recall == 1.0
