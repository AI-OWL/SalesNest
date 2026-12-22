"""
Pre-assessment knowledge-check: trailing practice before module_assessment,
grounded in condensed lesson taught-points (Prompt B / Feature 2 session).

New modules get a ``knowledge_check`` sequential session (5–7 mixed checkpoint
items). Legacy trailing ``quiz`` (5 MCQs) remains supported as a fallback path.
``ensure_pre_assessment_practice`` inserts ``knowledge_check`` when trailing
practice is missing.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional, Sequence

from app.features.hatch_courses.lesson_sequence import (
    is_lesson_sequence_block,
    taught_points_from_lesson_sequence,
)
from app.prompts.loader import render_prompt

logger = logging.getLogger(__name__)

# Stashed on module_metadata during generate so quiz screens get Prompt B grounding.
PRE_ASSESSMENT_TAUGHT_POINTS_KEY = "_pre_assessment_taught_points"
# How taught_points were produced: content_blocks | lesson_topics | empty.
PRE_ASSESSMENT_TAUGHT_POINTS_SOURCE_KEY = "_pre_assessment_taught_points_source"

_MAX_TAUGHT_POINTS = 28
_MAX_POINT_CHARS = 220
# Cap prose per block so early screens don't crowd out later topics.
_MAX_CHUNKS_PER_BLOCK = 5
_SKIP_BLOCK_TYPES = frozenset(
    {
        "intro",
        "tutor_welcome",
        "complete",
        "module_assessment",
        "module_assessment_report",
        "lesson_video",
        "quiz",
        "knowledge_check",
        "inline_quiz",
    }
)


def _str(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def _as_record(value: Any) -> Dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _as_list(value: Any) -> List[Any]:
    return value if isinstance(value, list) else []


def _append_chunk(out: List[str], text: str, *, limit: int) -> bool:
    """Append a chunk; return True when ``out`` has reached ``limit``."""
    cleaned = _str(text)
    if cleaned:
        out.append(cleaned[:_MAX_POINT_CHARS])
    return len(out) >= limit


def _collect_nested_editor_blocks(blocks: Sequence[Any], out: List[str], *, limit: int) -> bool:
    """
    Extract prose from nested editor payloads:

    ``content.blocks = [{type: paragraph|steps|rule|example_pair, ...}, ...]``
    """
    for item in blocks:
        row = _as_record(item)
        if not row:
            if _append_chunk(out, _str(item), limit=limit):
                return True
            continue
        btype = _str(row.get("type")).lower()
        if btype in ("paragraph", "text", "body", "callout", "note"):
            if _append_chunk(
                out,
                _str(row.get("content")) or _str(row.get("text")) or _str(row.get("body")),
                limit=limit,
            ):
                return True
        elif btype == "steps":
            steps = [_str(s) for s in _as_list(row.get("steps")) if _str(s)]
            if steps and _append_chunk(out, "Steps: " + " | ".join(steps), limit=limit):
                return True
        elif btype in ("rule", "takeaway", "key_takeaway"):
            label = _str(row.get("ruleLabel")) or _str(row.get("label")) or "Rule"
            body = _str(row.get("content")) or _str(row.get("text"))
            if body and _append_chunk(out, f"{label}: {body}", limit=limit):
                return True
        elif btype in ("example_pair", "example"):
            good = _str(row.get("good"))
            bad = _str(row.get("bad"))
            if good and _append_chunk(out, f"Say this: {good}", limit=limit):
                return True
            if bad and _append_chunk(out, f"Not this: {bad}", limit=limit):
                return True
        else:
            body = (
                _str(row.get("content"))
                or _str(row.get("text"))
                or _str(row.get("body"))
                or _str(row.get("copy"))
            )
            if body and _append_chunk(out, body, limit=limit):
                return True
    return len(out) >= limit


def _collect_text_chunks(content: Any, *, limit: int = _MAX_CHUNKS_PER_BLOCK) -> List[str]:
    """Pull short prose snippets from common lesson payload shapes."""
    out: List[str] = []
    c = _as_record(content)
    if not c:
        if isinstance(content, str) and content.strip():
            return [content.strip()[:_MAX_POINT_CHARS]]
        return []

    for key in ("title", "text", "body", "copy", "message", "topic"):
        if _append_chunk(out, _str(c.get(key)), limit=limit):
            return out

    nested = _as_list(c.get("blocks"))
    if nested and _collect_nested_editor_blocks(nested, out, limit=limit):
        return out

    traits = [_str(t) for t in _as_list(c.get("traits")) if _str(t)]
    if traits and _append_chunk(out, "Traits: " + "; ".join(traits), limit=limit):
        return out

    for item in _as_list(c.get("learningContentItems")):
        row = _as_record(item)
        if row:
            heading = _str(row.get("title")) or _str(row.get("heading")) or _str(row.get("label"))
            body = _str(row.get("body")) or _str(row.get("text")) or _str(row.get("copy"))
            if body and _append_chunk(out, f"{heading}: {body}" if heading else body, limit=limit):
                return out
        elif _append_chunk(out, _str(item), limit=limit):
            return out

    for moment in _as_list(c.get("moments")):
        row = _as_record(moment)
        t = _str(row.get("text")) or _str(row.get("body"))
        label = _str(row.get("label"))
        if t and _append_chunk(out, f"{label}: {t}" if label else t, limit=limit):
            return out

    for col in _as_list(c.get("columns")):
        row = _as_record(col)
        heading = _str(row.get("heading")) or _str(row.get("header")) or _str(row.get("title"))
        body = (
            _str(row.get("body"))
            or _str(row.get("text"))
            or _str(row.get("copy"))
            or _str(row.get("content"))
        )
        if body and _append_chunk(out, f"{heading}: {body}" if heading else body, limit=limit):
            return out

    for card in _as_list(c.get("cards")):
        row = _as_record(card)
        heading = (
            _str(row.get("title"))
            or _str(row.get("topic"))
            or _str(row.get("heading"))
            or _str(row.get("label"))
        )
        body = _str(row.get("text")) or _str(row.get("body")) or _str(row.get("copy"))
        if body and _append_chunk(out, f"{heading}: {body}" if heading else body, limit=limit):
            return out

    for sec in _as_list(c.get("sections")) or _as_list(c.get("reading_sections")):
        row = _as_record(sec)
        heading = _str(row.get("heading")) or _str(row.get("title"))
        body = _str(row.get("body")) or _str(row.get("text")) or _str(row.get("content"))
        if body and _append_chunk(out, f"{heading}: {body}" if heading else body, limit=limit):
            return out

    return out[:limit]


def condense_module_taught_points(
    content_blocks: Sequence[Any],
    *,
    max_points: int = _MAX_TAUGHT_POINTS,
) -> List[str]:
    """
    Condense lesson block titles + key text into taught-point strings for Prompt B.

    Skips intro/assessment/quiz/video shells. Accepts ORM blocks or dicts with
    ``block_type``, ``title``, ``content``.
    """
    points: List[str] = []
    seen: set[str] = set()

    def _add(text: str) -> None:
        cleaned = " ".join((text or "").split())
        if not cleaned:
            return
        key = cleaned.lower()
        if key in seen:
            return
        seen.add(key)
        points.append(cleaned[:_MAX_POINT_CHARS])

    sorted_blocks = sorted(
        list(content_blocks or []),
        key=lambda b: int(getattr(b, "order_index", None) or _as_record(b).get("order_index") or 0),
    )

    for block in sorted_blocks:
        if isinstance(block, dict):
            btype = str(block.get("block_type") or "")
            title = _str(block.get("title"))
            content = block.get("content")
        else:
            btype = str(getattr(block, "block_type", "") or "")
            title = _str(getattr(block, "title", None))
            content = getattr(block, "content", None)

        if btype in _SKIP_BLOCK_TYPES or btype.startswith("checkpoint_"):
            continue
        if btype.startswith("activity_"):
            # Mid-module activities are practice, not primary teaching points.
            continue

        label = title or btype.replace("_", " ").strip()
        if label:
            _add(f"[{btype}] {label}")

        if is_lesson_sequence_block(btype):
            for point in taught_points_from_lesson_sequence(content):
                _add(point)
                if len(points) >= max_points:
                    return points[:max_points]
            continue

        for chunk in _collect_text_chunks(content, limit=_MAX_CHUNKS_PER_BLOCK):
            _add(chunk)
            if len(points) >= max_points:
                return points[:max_points]

    return points[:max_points]


def taught_points_grounding_section(
    taught_points: Sequence[str],
    *,
    block_type: str = "",
) -> str:
    """Prompt B — grounding block injected into quiz generation prompts."""
    points = [p for p in (taught_points or []) if str(p).strip()]
    if not points:
        return ""
    return render_prompt(
        "hatch/generation/pre_assessment_grounding.j2",
        {
            "taught_points": points,
            "block_type": block_type or "quiz",
        },
    ).strip()


def prepare_pre_assessment_quiz_for_module(
    *,
    content_types: Sequence[str],
    content_blocks: Sequence[Any] = (),
    module_metadata: Optional[Dict[str, Any]] = None,
    lesson_topics: Optional[Sequence[str]] = None,
) -> Dict[str, Any]:
    """
    Ensure trailing quiz in flow + stash taught_points for Prompt B.

    Prefer real ``content_blocks`` prose. ``lesson_topics`` is last-resort only
    when blocks are empty (should be rare once grounding runs after lessons).

    Returns keys: block_flow, module_metadata, taught_points, taught_points_source.
    """
    from app.features.hatch_courses.course_pedagogy import ensure_pre_assessment_practice

    flow = [str(x) for x in content_types]
    meta = dict(module_metadata) if isinstance(module_metadata, dict) else {}

    if "module_assessment" not in flow or "arena_intro" in flow:
        return {
            "block_flow": flow,
            "module_metadata": meta,
            "taught_points": [],
            "taught_points_source": "empty",
        }

    points = condense_module_taught_points(content_blocks)
    source = "content_blocks" if points else "empty"
    if not points and lesson_topics:
        points = [str(t).strip() for t in lesson_topics if str(t).strip()][:12]
        if points:
            source = "lesson_topics"

    new_flow = ensure_pre_assessment_practice(flow)
    if points:
        meta[PRE_ASSESSMENT_TAUGHT_POINTS_KEY] = list(points)[:24]
    meta[PRE_ASSESSMENT_TAUGHT_POINTS_SOURCE_KEY] = source
    logger.info(
        "[pre-assessment] quiz ensured module flow_tail=%s taught_points=%s source=%s",
        new_flow[-5:] if len(new_flow) >= 5 else new_flow,
        len(points),
        source,
    )
    return {
        "block_flow": new_flow,
        "module_metadata": meta,
        "taught_points": points,
        "taught_points_source": source,
    }


# ---------------------------------------------------------------------------
# Step 4 backfill classification
# ---------------------------------------------------------------------------

BACKFILL_SKIP_NO_CONTENT = "skipped — no content generated yet"
BACKFILL_SKIP_ALREADY_OK = "skipped — already has trailing practice"
BACKFILL_SKIP_NO_ASSESSMENT = "skipped — no module_assessment"
BACKFILL_TARGET = "backfill"


def module_flow_types(
    *,
    block_flow: Optional[Sequence[str]] = None,
    content_blocks: Sequence[Any] = (),
) -> List[str]:
    """Prefer ``block_flow``; fall back to ordered content-block types."""
    flow = [str(x) for x in (block_flow or []) if str(x)]
    if flow:
        return flow
    sorted_blocks = sorted(
        list(content_blocks or []),
        key=lambda b: int(getattr(b, "order_index", None) or _as_record(b).get("order_index") or 0),
    )
    out: List[str] = []
    for block in sorted_blocks:
        if isinstance(block, dict):
            out.append(str(block.get("block_type") or ""))
        else:
            out.append(str(getattr(block, "block_type", "") or ""))
    return out


def classify_pre_assessment_backfill_target(
    *,
    block_flow: Optional[Sequence[str]] = None,
    content_blocks: Sequence[Any] = (),
) -> Dict[str, Any]:
    """
    Classify a module for Step 4 backfill (quiz-only).

    Returns keys: status, taught_points_count, content_block_count, flow,
    insertion_index (where quiz would be inserted; None if not a target).
    Shells (zero content_blocks) are skipped until lessons exist.
    """
    from app.features.hatch_courses.course_pedagogy import (
        ensure_pre_assessment_practice,
        has_trailing_pre_assessment_practice,
    )

    blocks = list(content_blocks or [])
    flow = module_flow_types(block_flow=block_flow, content_blocks=blocks)
    points = condense_module_taught_points(blocks)
    n_blocks = len(blocks)
    n_points = len(points)
    insertion_index: Optional[int] = None

    if "module_assessment" not in flow:
        status = BACKFILL_SKIP_NO_ASSESSMENT
    elif has_trailing_pre_assessment_practice(flow):
        status = BACKFILL_SKIP_ALREADY_OK
    elif n_blocks == 0:
        status = BACKFILL_SKIP_NO_CONTENT
    else:
        status = BACKFILL_TARGET
        # Quiz-only backfill path (paused 26-module job) — do not insert knowledge_check.
        proposed = ensure_pre_assessment_practice(list(flow), practice_type="quiz")
        if "quiz" in proposed:
            # Prefer the quiz immediately before module_assessment.
            assess = proposed.index("module_assessment")
            for i in range(assess - 1, -1, -1):
                if proposed[i] == "quiz":
                    insertion_index = i
                    break
            if insertion_index is None:
                insertion_index = proposed.index("quiz")

    return {
        "status": status,
        "taught_points_count": n_points,
        "content_block_count": n_blocks,
        "flow": flow,
        "insertion_index": insertion_index,
    }
