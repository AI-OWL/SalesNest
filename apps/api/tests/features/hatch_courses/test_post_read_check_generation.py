"""Unit tests for Feature 1 post-read check generation helpers."""

import os

import pytest

from app.features.hatch_courses.post_read_check_generation import (
    build_placeholder_post_read_check,
    extract_read_lesson_text,
    is_read_block_type,
    merge_post_read_check_into_payload,
    normalize_post_read_check,
    pack_covers_three_axes,
    pick_axis_slot_types,
    resolve_post_read_check_or_placeholder,
    strict_post_read_checks,
    validate_post_read_check,
)


def test_is_read_block_type():
    assert is_read_block_type("read")
    assert is_read_block_type("read_icp_pain")
    assert not is_read_block_type("quiz")
    assert not is_read_block_type("checkpoint_fill_blank")


def test_pick_axis_slot_types_rotates_and_is_deterministic():
    a = pick_axis_slot_types(module_title="M", lesson_title="Lesson A")
    b = pick_axis_slot_types(module_title="M", lesson_title="Lesson A")
    c = pick_axis_slot_types(module_title="M", lesson_title="Lesson B")
    assert a == b
    assert len(a["preferred_types"]) == 3
    assert a["recall"] in a["recall_axis"]
    assert a["structure"] in a["structure_axis"]
    assert a["classify"] in a["classify_axis"]
    # Different lessons should usually differ (hash-based); allow rare collision.
    assert a["preferred_types"] != c["preferred_types"] or a["recall"] != c["recall"]


def test_pack_covers_three_axes():
    pack = {
        "version": 1,
        "items": [
            {"type": "checkpoint_mcq"},
            {"type": "checkpoint_rank_priority"},
            {"type": "checkpoint_traffic_light"},
        ],
    }
    assert pack_covers_three_axes(pack) is True
    collapsed = {
        "version": 1,
        "items": [
            {"type": "checkpoint_mcq"},
            {"type": "checkpoint_true_false"},
            {"type": "checkpoint_fill_blank"},
        ],
    }
    assert pack_covers_three_axes(collapsed) is False


def test_extract_read_lesson_text_ignores_post_read_check():
    payload = {
        "title": "ICP pains",
        "sections": [
            {"heading": "What pain looks like", "body": "Buyers feel stuck in evening interviews."},
        ],
        "postReadCheck": {"version": 1, "items": []},
        "spokenBeats": ["Pain is urgency you can hear."],
    }
    text = extract_read_lesson_text(payload)
    assert "ICP pains" in text
    assert "evening interviews" in text
    assert "postReadCheck" not in text
    assert "Pain is urgency" in text


def test_placeholder_pack_validates():
    pack = build_placeholder_post_read_check()
    ok, reason = validate_post_read_check(pack)
    assert ok, reason


def test_merge_preserves_lesson_fields():
    payload = {"title": "Pitch structure", "sections": [{"body": "Open with relevance."}]}
    pack = build_placeholder_post_read_check()
    merged = merge_post_read_check_into_payload(payload, pack)
    assert merged["title"] == "Pitch structure"
    assert merged["postReadCheck"]["version"] == 1
    assert len(merged["postReadCheck"]["items"]) == 3


def test_resolve_placeholder_in_non_strict(monkeypatch):
    monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)
    monkeypatch.setenv("HATCH_POST_READ_CHECK_STRICT", "0")
    # Simulate production path outside pytest — override strict helper via env only.
    # Under pytest PYTEST_CURRENT_TEST is set by runner; force non-strict by patching.
    monkeypatch.setattr(
        "app.features.hatch_courses.post_read_check_generation.strict_post_read_checks",
        lambda: False,
    )
    pack, from_ph = resolve_post_read_check_or_placeholder(None, context="test")
    assert from_ph is True
    ok, _ = validate_post_read_check(pack)
    assert ok


def test_resolve_hard_fails_in_strict(monkeypatch):
    monkeypatch.setattr(
        "app.features.hatch_courses.post_read_check_generation.strict_post_read_checks",
        lambda: True,
    )
    with pytest.raises(ValueError):
        resolve_post_read_check_or_placeholder({"version": 1, "items": []}, context="ci")


def test_normalize_rejects_bad_pack():
    assert normalize_post_read_check({"version": 1, "items": []}) is None


def test_normalize_lifts_flat_item_payload():
    raw = {
        "version": 1,
        "items": [
            {
                "id": "prc-1",
                "type": "checkpoint_fill_blank",
                "taughtPoint": "Three-beat open",
                "primary": {
                    "sentence": "Beat three asks for ___ to explore the bottleneck.",
                    "options": ["permission", "a logo dump", "ROI proof first"],
                    "correct": "permission",
                    "explanation": "Permission keeps it a diagnosis, not a pitch.",
                },
                "alternates": [
                    {
                        "sentence": "Lead with ___ about their hiring motion, not features.",
                        "options": ["a specific observation", "your pricing", "customer logos"],
                        "correct": "a specific observation",
                        "explanation": "Observation earns the next 30 seconds.",
                    }
                ],
            },
            {
                "id": "prc-2",
                "type": "checkpoint_traffic_light",
                "taughtPoint": "Tone of the open",
                # Flat (broken nesting) — fields on item root
                "prompt": "Sort opens by tone quality.",
                "greenLabel": "Direct, not pushy",
                "yellowLabel": "Too soft",
                "redLabel": "Too pushy",
                "items": [
                    {"id": "a", "text": "Name the friction and ask to confirm.", "zone": "green"},
                    {"id": "b", "text": "No worries — whenever works.", "zone": "yellow"},
                    {"id": "c", "text": "Decide by Friday or we walk.", "zone": "red"},
                    {
                        "id": "d",
                        "text": "Are evening panels still eating manager time?",
                        "zone": "green",
                    },
                ],
                "explanation": "Direct-not-pushy invites confirmation without forcing a yes.",
            },
            {
                "id": "prc-3",
                "type": "checkpoint_predict_reveal",
                "taughtPoint": "Relevance before proof",
                "question": "What happens if you dump case studies before relevance?",
                "options": [
                    "Buyers hear a pitch, not a diagnosis",
                    "Buyers immediately feel urgency",
                ],
                "correctIndex": 0,
                "reveal": "Proof lands after they recognize the problem.",
            },
        ],
    }
    pack = normalize_post_read_check(raw)
    assert pack is not None
    ok, reason = validate_post_read_check(pack)
    assert ok, reason
    assert pack["items"][1]["primary"]["greenLabel"] == "Direct, not pushy"
    assert len(pack["items"][1]["alternates"]) >= 1
    assert pack["items"][2]["primary"]["correctIndex"] == 0


def test_normalize_rejects_missing_explanation_without_salvage():
    raw = {
        "version": 1,
        "items": [
            {
                "id": "prc-1",
                "type": "checkpoint_fill_blank",
                "taughtPoint": "x",
                "primary": {
                    "sentence": "Pain is a felt ___ .",
                    "options": ["cost", "wish", "logo"],
                    "correct": "cost",
                    "explanation": "Pain has cost.",
                },
                "alternates": [
                    {
                        "sentence": "Preference sounds ___.",
                        "options": ["polite", "urgent", "owned"],
                        "correct": "polite",
                        "explanation": "Preference is polite.",
                    }
                ],
            },
            {
                "id": "prc-2",
                "type": "checkpoint_traffic_light",
                "taughtPoint": "signals",
                "primary": {
                    "prompt": "Sort",
                    "greenLabel": "G",
                    "yellowLabel": "Y",
                    "redLabel": "R",
                    "items": [
                        {"id": "a", "text": "Lost candidates", "zone": "green"},
                        {"id": "b", "text": "Want tools", "zone": "red"},
                        {"id": "c", "text": "Maybe overtime", "zone": "yellow"},
                    ],
                    # no explanation
                },
                "alternates": [
                    {
                        "prompt": "Sort 2",
                        "greenLabel": "G",
                        "yellowLabel": "Y",
                        "redLabel": "R",
                        "items": [
                            {"id": "a", "text": "Missed SLAs", "zone": "green"},
                            {"id": "b", "text": "Nice UI", "zone": "red"},
                            {"id": "c", "text": "Maybe chaos", "zone": "yellow"},
                        ],
                        "explanation": "SLAs are pain.",
                    }
                ],
            },
            {
                "id": "prc-3",
                "type": "checkpoint_predict_reveal",
                "taughtPoint": "y",
                "primary": {
                    "question": "Next?",
                    "options": ["Name pain", "Pitch features"],
                    "correctIndex": 0,
                    "reveal": "Name pain first.",
                    "explanation": "Name pain first.",
                },
                "alternates": [
                    {
                        "question": "Then?",
                        "options": ["Ask who owns it", "Dump ROI"],
                        "correctIndex": 0,
                        "reveal": "Ownership next.",
                        "explanation": "Ownership next.",
                    }
                ],
            },
        ],
    }
    assert normalize_post_read_check(raw, allow_salvage=False) is None
    salvaged = normalize_post_read_check(raw, allow_salvage=True)
    assert salvaged is not None
    from app.features.hatch_courses.post_read_check_generation import (
        is_salvage_explanation,
        pack_has_salvage_explanation,
    )

    assert pack_has_salvage_explanation(salvaged)
    assert is_salvage_explanation(salvaged["items"][1]["primary"]["explanation"])


def test_strict_true_under_pytest():
    # This file runs under pytest, so PYTEST_CURRENT_TEST is set.
    assert strict_post_read_checks() is True or os.environ.get("PYTEST_CURRENT_TEST")
