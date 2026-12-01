"""Helpers to decide whether a Hatch module has fully generated content."""

from __future__ import annotations

from typing import Any, Optional, Sequence

from sqlalchemy.orm import Session

from app.models.hatch_module_content_blocks import HatchModuleContentBlock

# Pipeline slots filled asynchronously after lesson text exists. Completeness for
# "lesson content ready" must not require these — otherwise Create lesson fails
# when videos are still queued / placeholders were not written yet.
_ASYNC_PIPELINE_BLOCK_TYPES = frozenset({"lesson_video"})


# Generation fallbacks / FE pending copy — must NOT count as real lessons.
def expected_block_count(block_flow: Optional[Sequence[str]]) -> int:
    if not block_flow:
        return 0
    return len(
        [b for b in block_flow if b and str(b).strip().lower() not in _ASYNC_PIPELINE_BLOCK_TYPES]
    )


def text_is_placeholder(text: str) -> bool:
    """True for stub copy written when LLM generation failed or content is pending."""
    low = (text or "").strip().lower()
    if not low:
        return True
    if "is being prepared" in low:
        return True
    if "content for this lesson" in low and "prepared" in low:
        return True
    return False


_BODY_KEYS = (
    "moments",
    "sections",
    "reading_sections",
    "lesson_content",
    "body",
    "text",
    "cards",
    "columns",
    "items",
    "question",
    "options",
    "prompt",
    "sentence",
    "instruction",
    "instructions",
    "scenarios",
    "lines",
    "fields",
    "stem",
    "goodExample",
    "good_example",
    "badExample",
    "bad_example",
)


def block_content_is_populated(content: Any) -> bool:
    """True when a content block payload has real lesson material (not empty/placeholder)."""
    if content is None:
        return False
    if isinstance(content, str):
        return bool(content.strip()) and not text_is_placeholder(content)
    if isinstance(content, list):
        return any(block_content_is_populated(item) for item in content)
    if not isinstance(content, dict):
        return True

    meta_keys = frozenset(
        {"library_admin_context", "library_hatch_notes", "postReadCheck"},
    )
    title_only_keys = frozenset(
        {
            "title",
            "subtitle",
            "heading",
            "label",
            "name",
            "topic",
            # Moment/card metadata — not lesson body (e.g. kind="point" must not mask stub text).
            "kind",
            "type",
            "id",
            "icon",
        },
    )
    meaningful = {
        k: v for k, v in content.items() if not str(k).startswith("__") and k not in meta_keys
    }
    if not meaningful:
        return False

    non_title = [(k, v) for k, v in meaningful.items() if k not in title_only_keys]
    if non_title:
        return any(block_content_is_populated(v) for _, v in non_title)

    return False


def resolve_block_flow_for_module(module: Any) -> Optional[list[str]]:
    """Stored plan only — never infer Sales Ramp screens from order/title.

    Guessing a longer new-hire flow keeps Needs lessons on after a real generate.
    """
    flow = getattr(module, "block_flow", None)
    if isinstance(flow, list) and flow:
        return [str(x) for x in flow if x]
    meta = getattr(module, "module_metadata", None) or {}
    if isinstance(meta, dict):
        for key in ("content_types", "default_content_types", "block_flow"):
            raw = meta.get(key)
            if isinstance(raw, list) and raw:
                return [str(x) for x in raw if x]
    return None


def module_needs_lessons_for_library(module: Any) -> bool:
    """Library card + module list: missing blocks or placeholder/stub lesson copy."""
    blocks = list(getattr(module, "content_blocks", None) or [])
    rows = pedagogical_content_blocks(blocks)
    if not rows:
        return True
    if any(not block_content_is_populated(getattr(b, "content", None)) for b in rows):
        return True
    flow = resolve_block_flow_for_module(module)
    if not flow:
        return False
    return not module_blocks_have_complete_content(blocks, flow)


def module_needs_lesson_content(blocks: Sequence[Any], block_flow: Optional[Sequence[str]]) -> bool:
    return not module_blocks_have_complete_content(blocks, block_flow)


def pedagogical_content_blocks(blocks: Sequence[Any]) -> list[Any]:
    """Drop async pipeline slots (e.g. lesson_video) so rows align with block_flow."""
    out: list[Any] = []
    for block in blocks or []:
        bt = str(getattr(block, "block_type", None) or "").strip().lower()
        if bt in _ASYNC_PIPELINE_BLOCK_TYPES:
            continue
        out.append(block)
    return out


def module_blocks_have_complete_content(
    blocks: Sequence[Any],
    block_flow: Optional[Sequence[str]],
    *,
    module_metadata: Any = None,
) -> bool:
    """In-memory completeness check (no DB) — used by serialize + tests.

    ``order_index`` may be 0-based or 1-based (ContentGenerator writes 1-based
    sequential indexes). Match pedagogical flow slots by sorted order, not by
    assuming ``order_index == enumerate(block_flow)``.
    """
    rows = pedagogical_content_blocks(blocks)
    expected = expected_block_count(block_flow)
    if expected == 0:
        if not rows:
            return False
        return all(block_content_is_populated(getattr(b, "content", None)) for b in rows)
    if len(rows) < expected:
        return False

    planned = [
        str(b)
        for b in (block_flow or [])
        if b and str(b).strip().lower() not in _ASYNC_PIPELINE_BLOCK_TYPES
    ]
    if not planned:
        return False

    sorted_rows = sorted(
        rows,
        key=lambda b: (
            int(getattr(b, "order_index", 10**9))
            if getattr(b, "order_index", None) is not None
            else 10**9
        ),
    )
    if len(sorted_rows) < len(planned):
        return False

    for i, _bt in enumerate(planned):
        block = sorted_rows[i]
        if not block_content_is_populated(getattr(block, "content", None)):
            return False

    from app.features.hatch_courses.examples_block_gate import (
        canonical_module_examples_satisfied,
        should_enforce_examples_gate,
    )

    if should_enforce_examples_gate(module_metadata):
        ex_idx = None
        try:
            from app.features.hatch_courses.course_pedagogy import (
                find_examples_block_index,
                is_examples_block_type,
            )

            ex_idx = find_examples_block_index(planned)
            enforce_cards = ex_idx is not None and is_examples_block_type(planned[ex_idx])
        except Exception:
            enforce_cards = False
        if enforce_cards:
            ok, _err = canonical_module_examples_satisfied(sorted_rows, planned)
            if not ok:
                return False

    from app.features.hatch_courses.checkpoint_content_gate import (
        module_checkpoint_content_satisfied,
    )

    ok, _err = module_checkpoint_content_satisfied(sorted_rows, planned)
    if not ok:
        return False
    return True


def module_has_complete_content(
    db: Session,
    module: Any,
    *,
    min_ratio: float = 1.0,
) -> bool:
    """
    True when the module has enough pedagogical content blocks matching its planned flow.

    Purely a content-completeness check — does NOT read module.status, since
    callers (e.g. ContentGenerator.generate_content) use this result to DECIDE
    module.status. Checking status here would make that circular: a freshly
    scaffolded module starts as "draft", so gating on status=="ready" means
    this always returns False on first generation, regardless of how much
    content actually landed.

    ``lesson_video`` slots are excluded: they are filled by the course-video
    pipeline after text generation and must not block library job success.
    """
    del min_ratio  # full coverage required
    flow = resolve_block_flow_for_module(module)
    blocks = (
        db.query(HatchModuleContentBlock)
        .filter(
            HatchModuleContentBlock.module_id == module.id,
            ~HatchModuleContentBlock.block_type.in_(list(_ASYNC_PIPELINE_BLOCK_TYPES)),
        )
        .all()
    )
    meta = getattr(module, "module_metadata", None)
    return module_blocks_have_complete_content(blocks, flow, module_metadata=meta)
