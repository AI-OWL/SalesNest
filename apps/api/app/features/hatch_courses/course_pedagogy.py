"""
Sales Ramp pedagogy: learning reads → examples → guided practice → voice certification.

Used for admin-created library courses and Hatch wizard scaffolding (not the fixed
13-module new-hire template, which uses typed read_* blocks in new_hire_course.py).
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Sequence

PEDAGOGY_SUFFIX: List[str] = [
    "module_assessment",
    "module_assessment_report",
    "complete",
]

PEDAGOGY_MARKER = "sales_ramp"


def slugify(text: str, max_len: int = 32) -> str:
    t = re.sub(r"[^a-z0-9]+", "_", (text or "").lower()).strip("_")
    return (t[:max_len] or "module").strip("_")


def pick_module_activity(module_title: str) -> str:
    t = (module_title or "").lower()
    if any(k in t for k in ("objection", "pushback", "resistance")):
        return "activity_objection_autopsy"
    if any(k in t for k in ("discovery", "question", "qualif")):
        return "activity_linkedin_autopsy"
    if any(k in t for k in ("pitch", "opening", "voicemail")):
        return "activity_pitch_judge"
    if any(k in t for k in ("icp", "persona", "rapport", "personality")):
        return "activity_personality_jukebox"
    if any(k in t for k in ("close", "closing", "commit")):
        return "activity_push_or_pause"
    if any(k in t for k in ("follow", "crm", "pipeline")):
        return "activity_wire_tap"
    return "activity_so_what"


def build_module_block_flow(
    num_lessons: int,
    *,
    activity: Optional[str] = None,
    module_title: str = "",
) -> List[str]:
    """
    intro → (video → lesson read) × N → (video → examples read) → quiz → activity → cert → complete.
    """
    # Local import avoids circular imports with new_hire_course helpers.
    from app.features.hatch_courses.new_hire_course import ensure_checkpoints_in_content_types

    # Admin-selected lesson count from outline — no artificial cap.
    n = max(2, int(num_lessons or 3))
    act = activity or pick_module_activity(module_title)
    inner: List[str] = []
    for _ in range(n):
        inner.extend(["lesson_video", "read"])
    inner.extend(["lesson_video", "read"])  # good/bad examples
    inner.extend(["quiz", act])
    flow = ["intro", *inner, *PEDAGOGY_SUFFIX]
    # Hash title so modules get a stable checkpoint rotation variety.
    offset = sum(ord(c) for c in (module_title or "")) % 7
    return ensure_checkpoints_in_content_types(
        flow,
        min_count=1,
        max_count=2,
        rotation_offset=offset,
    )


def lesson_titles_from_module(mod: Any) -> List[str]:
    """Extract lesson topic titles from outline module or dict."""
    lessons = getattr(mod, "lessons", None)
    if lessons is None and isinstance(mod, dict):
        lessons = mod.get("lessons")
    titles: List[str] = []
    if isinstance(lessons, list):
        for lr in lessons:
            if isinstance(lr, dict):
                t = str(lr.get("title") or lr.get("topic") or "").strip()
            else:
                t = str(getattr(lr, "title", "") or "").strip()
            if t:
                titles.append(t[:200])
    return titles


def module_uses_sales_ramp_pedagogy(module_metadata: Optional[Dict[str, Any]]) -> bool:
    if not isinstance(module_metadata, dict):
        return False
    return module_metadata.get("pedagogy") == PEDAGOGY_MARKER


def classify_read_screen(
    block_flow: Sequence[str],
    block_index: int,
) -> str:
    """Return 'lesson', 'examples', or 'other' for a read block at block_index."""
    read_indices = [i for i, bt in enumerate(block_flow) if bt == "read"]
    if block_index not in read_indices:
        return "other"
    pos = read_indices.index(block_index)
    if pos == len(read_indices) - 1:
        return "examples"
    return "lesson"


def lesson_topic_for_read_index(
    lesson_topics: Sequence[str],
    block_flow: Sequence[str],
    block_index: int,
) -> str:
    read_indices = [i for i, bt in enumerate(block_flow) if bt == "read"]
    if block_index not in read_indices:
        return ""
    pos = read_indices.index(block_index)
    if pos >= len(read_indices) - 1:
        return "Good and bad examples"
    if pos < len(lesson_topics):
        return lesson_topics[pos]
    return f"Lesson {pos + 1}"


def pedagogy_module_metadata(
    *,
    creation_brief: str,
    lesson_topics: List[str],
    difficulty: str = "standard",
    expectations: str = "",
) -> Dict[str, Any]:
    meta: Dict[str, Any] = {
        "pedagogy": PEDAGOGY_MARKER,
        "creation_brief": (creation_brief or "")[:12000],
        "lesson_topics": lesson_topics[:8],
        "difficulty": (difficulty or "standard")[:32],
    }
    if expectations:
        meta["expectations"] = expectations[:4000]
    return meta
