"""Phase 2: cross-document conflicts are validated in code and never auto-filled."""

from __future__ import annotations

from datetime import datetime, timezone

import pytest
from pydantic import ValidationError

from app.features.onboarding_rag import company_information_service as svc
from app.features.onboarding_rag import conflict_store, extractor_llm, pipeline
from app.features.onboarding_rag.conflict_check import (
    candidate_value_set,
    conflicts_from_fields,
    detect_field_conflict,
    normalize_claim,
)
from app.features.onboarding_rag.extractor_llm import ExtractedAlternative, ExtractedField
from app.features.onboarding_rag.field_registry import FIELD_BY_KEY, field_label
from app.features.onboarding_rag.schemas import ResolveConflictRequest
from app.features.onboarding_rag.vector_store import RetrievedChunk

PRICING = FIELD_BY_KEY["products.pricing_model"]
COMPETITORS = FIELD_BY_KEY["products.top_competitors"]

DECK = RetrievedChunk(1, 3, None, "document", "pricing-deck.pdf", "Plans start at $99/mo", 0.1)
PAGER = RetrievedChunk(2, 1, None, "document", "one-pager.pdf", "Only $129/mo", 0.2)
DECK_P5 = RetrievedChunk(3, 5, None, "document", "pricing-deck.pdf", "Enterprise $129/mo", 0.3)
BY_NUMBER = {1: DECK, 2: PAGER, 3: DECK_P5}


def _ext(value="$99/mo", confidence=0.95, sources=(1,), alternatives=()):
    return ExtractedField(
        value=value,
        confidence=confidence,
        source_numbers=list(sources),
        alternatives=list(alternatives),
    )


# ---------------------------------------------------------------------------
# Parsing the extended extraction JSON
# ---------------------------------------------------------------------------
def test_parse_reads_conflicting_values_and_tolerates_junk():
    parsed = {
        "fields": {
            "products.pricing_model": {
                "value": "$99/mo",
                "confidence": 0.9,
                "source_chunks": [1, True, "2"],
                "conflicting_values": [
                    {"value": "$129/mo", "confidence": "0.8", "source_chunks": [2]},
                    "not-an-object",
                    {"value": "$149/mo", "confidence": "high"},
                ],
            }
        }
    }
    out = extractor_llm._parse_extracted_fields([PRICING], parsed)
    ext = out["products.pricing_model"]
    assert ext.source_numbers == [1]
    assert [a.value for a in ext.alternatives] == ["$129/mo", "$149/mo"]
    assert ext.alternatives[0].confidence == pytest.approx(0.8)
    assert ext.alternatives[1].confidence is None
    assert ext.alternatives[1].source_numbers == []


def test_parse_without_conflicting_values_has_no_alternatives():
    parsed = {"fields": {"products.pricing_model": {"value": "$99", "confidence": 0.9}}}
    assert (
        extractor_llm._parse_extracted_fields([PRICING], parsed)[
            "products.pricing_model"
        ].alternatives
        == []
    )


# ---------------------------------------------------------------------------
# Code-side validation: only cross-file disagreement counts
# ---------------------------------------------------------------------------
def test_different_files_with_different_values_is_a_conflict():
    ext = _ext(alternatives=[ExtractedAlternative("$129/mo", [2], 0.8)])
    cands = detect_field_conflict(PRICING, ext, BY_NUMBER)
    assert cands is not None
    assert [c.value for c in cands] == ["$99/mo", "$129/mo"]
    assert cands[0].sources[0].filename == "pricing-deck.pdf"
    assert cands[0].sources[0].page == 3
    assert cands[1].sources[0].filename == "one-pager.pdf"


def test_same_file_disagreement_is_not_a_cross_document_conflict():
    ext = _ext(alternatives=[ExtractedAlternative("$129/mo", [3])])
    assert detect_field_conflict(PRICING, ext, BY_NUMBER) is None


def test_alternative_citing_an_extra_file_still_counts():
    ext = _ext(alternatives=[ExtractedAlternative("$129/mo", [3, 2])])
    assert detect_field_conflict(PRICING, ext, BY_NUMBER) is not None


def test_rewording_of_the_same_value_is_not_a_conflict():
    ext = _ext(alternatives=[ExtractedAlternative("  $99/MO. ", [2])])
    assert detect_field_conflict(PRICING, ext, BY_NUMBER) is None


def test_alternative_without_resolvable_citation_is_ignored():
    ext = _ext(alternatives=[ExtractedAlternative("$129/mo", [42])])
    assert detect_field_conflict(PRICING, ext, BY_NUMBER) is None


def test_primary_without_citation_cannot_anchor_a_conflict():
    ext = _ext(sources=(), alternatives=[ExtractedAlternative("$129/mo", [2])])
    assert detect_field_conflict(PRICING, ext, BY_NUMBER) is None


def test_list_fields_accumulate_instead_of_conflicting():
    ext = _ext(value=["Acme"], alternatives=[ExtractedAlternative(["Globex"], [2])])
    assert detect_field_conflict(COMPETITORS, ext, BY_NUMBER) is None


def test_candidates_are_capped_and_deduplicated():
    files = {n: RetrievedChunk(n, 1, None, "document", f"f{n}.pdf", "x", 0.0) for n in range(1, 9)}
    alts = [ExtractedAlternative(f"${n}", [n]) for n in range(2, 9)]
    alts.insert(1, ExtractedAlternative("$2", [3]))
    cands = detect_field_conflict(PRICING, _ext(value="$1", alternatives=alts), files)
    assert cands is not None and len(cands) == 4
    assert len({normalize_claim(c.value) for c in cands}) == 4


def test_candidate_sources_carry_document_dates():
    dates = {"pricing-deck.pdf": datetime(2026, 1, 2, tzinfo=timezone.utc), "one-pager.pdf": None}
    ext = _ext(alternatives=[ExtractedAlternative("$129/mo", [2])])
    cands = detect_field_conflict(PRICING, ext, BY_NUMBER, dates)
    assert cands[0].sources[0].document_date.startswith("2026-01-02")
    assert cands[1].sources[0].document_date is None


# ---------------------------------------------------------------------------
# A conflicted field is never auto-filled, whatever the confidence
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("confidence", [0.99, 0.80, 0.50, 0.10])
def test_conflicted_field_has_no_value_at_any_confidence(confidence):
    ext = _ext(confidence=confidence, alternatives=[ExtractedAlternative("$129/mo", [2])])
    payload = pipeline._field_payload(PRICING, ext, BY_NUMBER)
    assert payload["autofill"] == "conflict"
    assert payload["value"] == ""
    assert len(payload["conflict_candidates"]) == 2
    assert payload["source_document_date"] is None
    assert {s["filename"] for s in payload["sources"]} == {"pricing-deck.pdf", "one-pager.pdf"}


def test_non_conflicted_field_keeps_the_existing_confidence_gate():
    auto = pipeline._field_payload(PRICING, _ext(confidence=0.95), BY_NUMBER)
    suggest = pipeline._field_payload(PRICING, _ext(confidence=0.6), BY_NUMBER)
    skipped = pipeline._field_payload(PRICING, _ext(confidence=0.2), BY_NUMBER)
    assert auto["autofill"] == "auto_apply" and auto["value"] == "$99/mo"
    assert suggest["autofill"] == "suggest"
    assert skipped is None


async def test_run_ingestion_writes_conflict_without_value(monkeypatch):
    from app.config import settings

    from .test_onboarding_rag import _patch_pipeline

    monkeypatch.setattr(settings, "ONBOARDING_RAG_TIER_SMALL_TOKENS", 10_000_000)

    def extract_result(group_name, specs, chunks):
        if group_name != "products":
            return {}
        return {
            "products.pricing_model": ExtractedField(
                "$99/mo", 0.97, [1], [ExtractedAlternative("$129/mo", [2], 0.9)]
            ),
            "products.one_line_pitch": ExtractedField("We sell widgets", 0.95, [1]),
        }

    # Ground the auto-applied pitch in the cited chunk; otherwise the pipeline
    # drops it as ungrounded and the sibling-field assertion never runs.
    pitch_deck = RetrievedChunk(
        1,
        3,
        None,
        "document",
        "pricing-deck.pdf",
        "We sell widgets. Plans start at $99/mo",
        0.1,
    )
    fake = _patch_pipeline(
        monkeypatch, tier_chunks=[pitch_deck, PAGER], extract_result=extract_result
    )
    synced = {}

    def fake_apply(session_id, fields, evaluated):
        synced["detected"] = conflicts_from_fields(fields)
        synced["evaluated"] = set(evaluated)
        return fields

    monkeypatch.setattr(pipeline, "_apply_conflict_state", fake_apply)
    monkeypatch.setattr(pipeline, "_persist_org_field_meta_if_bound", lambda *a, **k: None)

    sources = [
        pipeline.SourceInput(text="Pricing context " * 20, filename="notes.txt", source_type="note")
    ]
    await pipeline.run_ingestion("job-c", "sess-c", sources)

    fields = fake.maps["sess-c"]["fields"]
    assert fields["products.pricing_model"]["autofill"] == "conflict"
    assert fields["products.pricing_model"]["value"] == ""
    assert fields["products.one_line_pitch"]["autofill"] == "auto_apply"
    assert set(synced["detected"]) == {"products.pricing_model"}
    assert {"products.pricing_model", "products.one_line_pitch"} <= synced["evaluated"]
    assert fake.jobs["job-c"]["stats"]["conflicts"] == 1


def test_human_resolution_replaces_the_conflict_in_the_map(monkeypatch):
    class _Session:
        def __enter__(self):
            return object()

        def __exit__(self, *exc):
            return False

    import app.core.database as database
    from app.features.onboarding_rag import gap_check

    monkeypatch.setattr(database, "get_db_session", lambda: _Session())
    monkeypatch.setattr(gap_check, "_resolve_organization_id", lambda sid: "org-1")
    monkeypatch.setattr(
        conflict_store,
        "sync_session_conflicts",
        lambda db, sid, detected, evaluated, organization_id=None: {
            "products.pricing_model": "$129/mo"
        },
    )
    ext = _ext(alternatives=[ExtractedAlternative("$129/mo", [2])])
    fields = {"products.pricing_model": pipeline._field_payload(PRICING, ext, BY_NUMBER)}
    out = pipeline._apply_conflict_state("sess", fields, ["products.pricing_model"])
    resolved = out["products.pricing_model"]
    assert resolved["value"] == "$129/mo"
    assert resolved["autofill"] == "auto_apply"
    assert resolved["human_resolved"] is True
    assert resolved["conflict_candidates"] == []


def test_conflict_sync_failure_leaves_fields_valueless(monkeypatch):
    import app.core.database as database

    def boom():
        raise RuntimeError("db down")

    monkeypatch.setattr(database, "get_db_session", boom)
    ext = _ext(alternatives=[ExtractedAlternative("$129/mo", [2])])
    fields = {"products.pricing_model": pipeline._field_payload(PRICING, ext, BY_NUMBER)}
    out = pipeline._apply_conflict_state("sess", fields, ["products.pricing_model"])
    assert out["products.pricing_model"]["value"] == ""


# ---------------------------------------------------------------------------
# Re-extraction never overrides a human decision
# ---------------------------------------------------------------------------
def _row(key, status, values, resolved=None, row_id="r1"):
    return {
        "id": row_id,
        "field_key": key,
        "status": status,
        "candidates": [{"value": v} for v in values],
        "resolved_value": resolved,
    }


def test_plan_inserts_new_conflicts():
    plan = conflict_store.plan_conflict_sync({}, {"k": [{"value": "a"}, {"value": "b"}]}, ["k"])
    assert plan.insert == ["k"] and not plan.reopen and not plan.delete


def test_plan_keeps_resolution_when_the_same_values_reappear():
    existing = {"k": _row("k", "resolved", ["a", "b"], resolved="b")}
    plan = conflict_store.plan_conflict_sync(
        existing, {"k": [{"value": "B"}, {"value": "a"}]}, ["k"]
    )
    assert plan.refresh == ["k"] and not plan.reopen
    assert plan.resolved_values == {"k": "b"}


def test_plan_keeps_deferral_when_the_same_values_reappear():
    existing = {"k": _row("k", "deferred", ["a", "b"])}
    plan = conflict_store.plan_conflict_sync(
        existing, {"k": [{"value": "a"}, {"value": "b"}]}, ["k"]
    )
    assert plan.refresh == ["k"] and not plan.reopen and not plan.delete


def test_plan_reopens_when_new_evidence_changes_the_values():
    existing = {"k": _row("k", "resolved", ["a", "b"], resolved="b")}
    plan = conflict_store.plan_conflict_sync(
        existing, {"k": [{"value": "a"}, {"value": "c"}]}, ["k"]
    )
    assert plan.reopen == ["k"]
    assert "k" not in plan.resolved_values


def test_plan_keeps_resolved_value_when_conflict_disappears():
    existing = {"k": _row("k", "resolved", ["a", "b"], resolved="b")}
    plan = conflict_store.plan_conflict_sync(existing, {}, ["k"])
    assert not plan.delete
    assert plan.resolved_values == {"k": "b"}


def test_plan_drops_open_rows_that_no_longer_conflict_only_if_evaluated():
    existing = {
        "a": _row("a", "unresolved", ["1", "2"], row_id="ra"),
        "b": _row("b", "deferred", ["1", "2"], row_id="rb"),
        "c": _row("c", "unresolved", ["1", "2"], row_id="rc"),
    }
    plan = conflict_store.plan_conflict_sync(existing, {}, ["a", "b"])
    assert sorted(plan.delete) == ["ra", "rb"]


def test_candidate_value_set_ignores_order_and_case():
    assert candidate_value_set([{"value": "$99"}, {"value": "X"}]) == candidate_value_set(
        [{"value": "x "}, {"value": "$99"}]
    )


# ---------------------------------------------------------------------------
# Resolve / defer service (org-scoped, idempotent)
# ---------------------------------------------------------------------------
class _ConflictDb:
    def __init__(self, row):
        self.row = row
        self.calls = []


@pytest.fixture
def conflict_env(monkeypatch):
    row = {
        "id": "c1",
        "session_id": "sess",
        "organization_id": "org-1",
        "field_key": "products.pricing_model",
        "status": "unresolved",
        "resolved_value": None,
        "resolution_source": None,
        "candidates": [
            {
                "value": "$99/mo",
                "sources": [
                    {
                        "filename": "deck.pdf",
                        "page": 3,
                        "document_date": "2026-01-02T00:00:00+00:00",
                    }
                ],
            },
            {
                "value": "$129/mo",
                "sources": [{"filename": "pager.pdf", "page": 1, "document_date": None}],
            },
        ],
    }
    env = _ConflictDb(row)

    def lock(db, org, cid):
        if org != "org-1" or cid != "c1":
            return None
        return dict(env.row)

    def mark_resolved(db, cid, *, value, source, user_id):
        env.calls.append(("resolve", value, source, user_id))
        env.row.update(status="resolved", resolved_value=value, resolution_source=source)

    monkeypatch.setattr(conflict_store, "lock_org_conflict", lock)
    monkeypatch.setattr(conflict_store, "mark_resolved", mark_resolved)
    monkeypatch.setattr(
        conflict_store,
        "apply_resolution_to_map",
        lambda db, sid, key, value: env.calls.append(("map", sid, key, value)),
    )
    monkeypatch.setattr(
        svc,
        "record_human_value",
        lambda db, org, key, **kw: env.calls.append(("meta", org, key, kw)),
    )
    return env


def test_resolve_with_candidate_records_provenance(conflict_env):
    item = svc.resolve_conflict(
        None, "org-1", "u1", "c1", ResolveConflictRequest(candidate_index=0)
    )
    assert item.status == "resolved" and item.resolved_value == "$99/mo"
    assert item.field_label == "Pricing"
    kinds = [c[0] for c in conflict_env.calls]
    assert kinds == ["resolve", "map", "meta"]
    meta = conflict_env.calls[2][3]
    assert meta["value_source"] == "conflict_resolution"
    assert meta["sources"][0]["filename"] == "deck.pdf"
    assert meta["source_document_date"] == datetime(2026, 1, 2, tzinfo=timezone.utc)


def test_resolve_with_undated_candidate_stays_unknown_age(conflict_env):
    svc.resolve_conflict(None, "org-1", "u1", "c1", ResolveConflictRequest(candidate_index=1))
    assert conflict_env.calls[2][3]["source_document_date"] is None


def test_resolve_with_custom_value_is_dated_now(conflict_env):
    item = svc.resolve_conflict(
        None, "org-1", "u1", "c1", ResolveConflictRequest(custom_value=" $109/mo ")
    )
    assert item.resolved_value == "$109/mo" and item.resolution_source == "custom"
    assert conflict_env.calls[2][3]["source_document_date"] is not None


def test_resolving_again_with_the_same_value_is_a_no_op(conflict_env):
    svc.resolve_conflict(None, "org-1", "u1", "c1", ResolveConflictRequest(candidate_index=0))
    conflict_env.calls.clear()
    svc.resolve_conflict(None, "org-1", "u1", "c1", ResolveConflictRequest(candidate_index=0))
    assert conflict_env.calls == []


def test_candidate_index_out_of_range_is_rejected(conflict_env):
    with pytest.raises(svc.InvalidRequest):
        svc.resolve_conflict(None, "org-1", "u1", "c1", ResolveConflictRequest(candidate_index=5))
    assert conflict_env.calls == []


def test_conflict_from_another_org_reads_as_missing(conflict_env):
    with pytest.raises(svc.NotFound):
        svc.resolve_conflict(None, "org-2", "u1", "c1", ResolveConflictRequest(candidate_index=0))
    assert conflict_env.calls == []


def test_defer_one_checks_org_scope_first(conflict_env, monkeypatch):
    monkeypatch.setattr(
        conflict_store, "mark_deferred", lambda *a, **k: pytest.fail("must not defer")
    )
    with pytest.raises(svc.NotFound):
        svc.defer_conflicts(None, "org-2", "u1", "c1")


def test_list_counts_unresolved_and_deferred(monkeypatch):
    rows = [
        {
            "id": "1",
            "field_key": "products.pricing_model",
            "status": "unresolved",
            "candidates": [],
        },
        {
            "id": "2",
            "field_key": "sales_process.sales_cycle_length",
            "status": "deferred",
            "candidates": [],
        },
        {
            "id": "3",
            "field_key": "sales_process.acv_deal_size",
            "status": "resolved",
            "candidates": [],
        },
    ]
    monkeypatch.setattr(conflict_store, "list_org_conflicts", lambda db, org: rows)
    out = svc.list_conflicts(None, "org-1")
    assert (out.unresolved_count, out.deferred_count) == (1, 1)
    assert out.conflicts[1].field_label == "Sales cycle length"


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"candidate_index": 0, "custom_value": "x"},
        {"custom_value": "   "},
        {"candidate_index": -1},
    ],
)
def test_resolve_request_requires_exactly_one_choice(body):
    with pytest.raises(ValidationError):
        ResolveConflictRequest(**body)


def test_field_label_fallback_is_readable():
    assert field_label("training.new_hire_failure_reasons") == "New hire failure reasons"


# ---------------------------------------------------------------------------
# Route guards
# ---------------------------------------------------------------------------
def _auth(role):
    from types import SimpleNamespace

    return SimpleNamespace(role=role, org_id="org-1", user_id="u1")


async def test_conflict_routes_reject_reps_and_allow_admins():
    from fastapi import HTTPException

    from app.features.onboarding_rag.company_information_routes import router

    guarded = {
        route.path: route.dependant.dependencies[0].call
        for route in router.routes
        if route.path.startswith("/conflicts")
    }
    assert set(guarded) == {
        "/conflicts",
        "/conflicts/defer-all",
        "/conflicts/{conflict_id}/resolve",
        "/conflicts/{conflict_id}/defer",
    }
    for guard in guarded.values():
        with pytest.raises(HTTPException) as denied:
            await guard(auth=_auth("salesrep"))
        assert denied.value.status_code == 403
        assert (await guard(auth=_auth("admin"))).role == "admin"
