"""Sequential access rules — learners must complete lessons and sections in order."""

from __future__ import annotations

from typing import Iterable, Optional


class SequentialAccessError(Exception):
    """Learner attempted to skip ahead of their current lesson or section."""

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


def completed_id_set(completed: Optional[Iterable]) -> set[str]:
    if not completed:
        return set()
    return {str(x) for x in completed}


def ordered_content_blocks(module) -> list:
    blocks = getattr(module, "content_blocks", None) or []
    return sorted(blocks, key=lambda b: b.order_index)


def is_block_unlocked(block, module, completed_ids: set[str]) -> bool:
    """True when every prior block (by order_index) is in completed_ids."""
    for prior in ordered_content_blocks(module):
        if str(prior.id) == str(block.id):
            return True
        if str(prior.id) not in completed_ids:
            return False
    return True


def is_module_unlocked(module, course_modules: list, progress_by_module_id: dict) -> bool:
    """True when the previous module (by order_index) is completed."""
    sorted_mods = sorted(course_modules, key=lambda m: m.order_index)
    idx = next((i for i, m in enumerate(sorted_mods) if str(m.id) == str(module.id)), -1)
    if idx <= 0:
        return True
    prev = sorted_mods[idx - 1]
    prev_prog = progress_by_module_id.get(str(prev.id))
    if prev_prog is None:
        return False
    status = getattr(prev_prog, "status", None) or (
        prev_prog.get("status") if isinstance(prev_prog, dict) else None
    )
    return status == "completed"


def all_content_blocks_completed(module, completed_ids: set[str]) -> bool:
    blocks = ordered_content_blocks(module)
    if not blocks:
        return True
    return all(str(b.id) in completed_ids for b in blocks)


def assert_block_can_access(block, module, completed_ids: set[str]) -> None:
    if not is_block_unlocked(block, module, completed_ids):
        raise SequentialAccessError("Complete the previous lesson before opening this one.")


def assert_block_can_complete(block, module, completed_ids: set[str]) -> None:
    if not is_block_unlocked(block, module, completed_ids):
        raise SequentialAccessError("Complete the previous lesson before continuing.")


def assert_module_can_start(module, course_modules: list, progress_by_module_id: dict) -> None:
    if not is_module_unlocked(module, course_modules, progress_by_module_id):
        raise SequentialAccessError("Complete the previous section before starting this one.")
