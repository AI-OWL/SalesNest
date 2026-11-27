"""Mock course fixture — structure only (no DB)."""

from __future__ import annotations

from app.features.hatch_dev.mock_course_fixture import (
    MOCK_BLOCK_FLOW,
    MOCK_COURSE_TITLE,
    mock_blocks,
)


def test_mock_course_title_is_prefixed():
    assert MOCK_COURSE_TITLE.startswith("[MOCK]")


def test_mock_blocks_align_with_block_flow():
    blocks = mock_blocks()
    assert len(blocks) == len(MOCK_BLOCK_FLOW)
    for i, (block_type, _title, content) in enumerate(blocks):
        assert block_type == MOCK_BLOCK_FLOW[i]
        assert isinstance(content, dict)
        assert content


def test_reads_include_post_read_check():
    reads = [c for bt, _t, c in mock_blocks() if bt == "read"]
    assert len(reads) == 2
    for payload in reads:
        prc = payload.get("postReadCheck")
        assert prc and prc.get("version") == 1
        assert len(prc.get("items") or []) == 3


def test_knowledge_check_has_three_mixed_types():
    kc = next(c for bt, _t, c in mock_blocks() if bt == "knowledge_check")
    types = {item["type"] for item in kc["items"]}
    assert "checkpoint_mcq" in types
    assert "checkpoint_fill_blank" in types
    assert "checkpoint_type_answer" in types
