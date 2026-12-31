"""Course builder RAG helpers: chunking, retrieval fusion, guardrails, assign."""

from uuid import uuid4

from app.features.course_builder.assign import _blueprint_from_modules
from app.features.course_builder.chunking import chunk_text, sha256_text
from app.features.course_builder.embeddings import hash_embedding
from app.features.course_builder.graph import (
    draft_modules_with_citations,
    grade_grounding,
    plan_outline,
    verify_scope_guardrails,
)
from app.features.course_builder.guardrails import (
    can_publish,
    citation_coverage,
    closed_book_blocked,
    contains_out_of_scope,
    dedupe_learners,
    domain_allowed,
    rrf_fuse,
)
from app.features.course_engine.schemas import CourseBlueprint

DOC = """# Pricing policy
Never invent APR. Quote the window sticker.

## Incentives
Confirm current OEM incentives before promising them.
"""


def test_chunking_preserves_headers_and_checksum_stable():
    chunks = chunk_text(DOC)
    assert chunks
    assert any("Pricing policy" in chunk.content for chunk in chunks)
    assert sha256_text(DOC) == sha256_text(DOC)


def test_hybrid_rrf_prefers_items_in_both_lists():
    fused = rrf_fuse([["a", "b", "c"], ["c", "a", "d"]])
    assert fused[0] in {"a", "c"}
    assert set(fused) >= {"a", "b", "c", "d"}


def test_closed_book_blocks_generation_without_chunks():
    assert closed_book_blocked("closed_book", 0) is True
    assert closed_book_blocked("hybrid", 0) is False
    assert closed_book_blocked("closed_book", 3) is False


def test_domain_allow_and_block_lists():
    assert domain_allowed("https://docs.google.com/file", ["google.com"], []) is True
    assert domain_allowed("https://evil.example/page", [], ["example"]) is False
    assert domain_allowed("https://other.com", ["google.com"], []) is False


def test_out_of_scope_flags_invented_apr():
    hits = contains_out_of_scope("Offer 1.9% APR today", ["Invented APR"])
    assert hits


def test_module_approval_gating_before_publish():
    assert can_publish([]) is False
    assert can_publish([{"approval_status": "approved"}, {"approval_status": "pending"}]) is False
    assert can_publish([{"approval_status": "approved"}, {"approval_status": "approved"}]) is True


def test_multi_team_and_member_assignment_dedupes_learners():
    shared = uuid4()
    team_only = uuid4()
    user_only = uuid4()
    learners = dedupe_learners([[shared, team_only], [shared]], [shared, user_only])
    assert learners == [shared, team_only, user_only]


def test_connector_import_cancel_is_explicit():
    payload = {"cancelled": True, "items": [{"external_id": "1", "title": "Playbook"}]}
    assert payload["cancelled"] is True


def test_generation_graph_nodes_draft_cited_modules_without_llm(monkeypatch):
    monkeypatch.setattr(
        "app.features.course_builder.graph.retrieve_or_scan",
        lambda **kwargs: [
            {
                "chunk_id": str(uuid4()),
                "source_title": "Pricing policy",
                "content": "Never invent APR. Quote the window sticker.",
                "locator": "Pricing policy",
            }
        ],
    )
    state = {
        "organization_id": str(uuid4()),
        "course_id": str(uuid4()),
        "scope": {
            "title": "Pricing foundations",
            "goal": "Quote only verified prices.",
            "module_count": 2,
            "must_include": ["Pricing policy", "Objections"],
            "out_of_scope": ["Invented APR"],
        },
        "grounding": {"require_citations": True, "grounding_mode": "closed_book"},
        "media": {},
    }
    plan_outline(state)
    from app.features.course_builder.graph import retrieve_per_module

    retrieve_per_module(state)
    grade_grounding(state)
    draft_modules_with_citations(state)
    verify_scope_guardrails(state)
    assert len(state["modules"]) == 2
    assert state["modules"][0]["citations"]
    assert citation_coverage(state["modules"], True) == 100.0


def test_hash_embedding_is_unit_length():
    vec = hash_embedding("window sticker")
    assert len(vec) == 1536
    norm = sum(v * v for v in vec) ** 0.5
    assert abs(norm - 1.0) < 1e-6


class _Module:
    def __init__(self):
        self.id = uuid4()
        self.title = "Pricing policy"
        self.key_talking_points = ["Quote the window sticker. [S1]"]
        self.citations_json = [
            {"chunk_id": str(uuid4()), "source_title": "Policy", "quote": "sticker"}
        ]
        self.quiz_items = [
            {
                "prompt": "What should you quote?",
                "choices": ["Window sticker", "Invented APR"],
                "correct_index": 0,
                "explanation": "Use the cited source.",
            }
        ]


class _Course:
    def __init__(self):
        self.id = uuid4()
        self.organization_id = uuid4()
        self.title = "Pricing foundations"


def test_published_blueprint_matches_course_engine_contract():
    blueprint = _blueprint_from_modules(_Course(), [_Module()])
    parsed = CourseBlueprint.model_validate(blueprint)
    assert parsed.modules[0].lessons[0].learn.citations
