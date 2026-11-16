"""
Sales Ramp pedagogy: micro-module reads (4-Anchor) → examples → guided practice drills
→ end-of-module voice certification (boss fight).

Reads are short WIIFM → concept → show-don't-tell → steal-this screens. Knowledge
checks are sales drills before the LiveKit module_assessment. Voice practice is
module-end only (not after every read).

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

_MAX_LESSONS_PER_MODULE = 6

# Legacy quiz alias (FE adapter maps inline_quiz → quiz).
_QUIZ_BLOCK_TYPES = frozenset({"quiz", "inline_quiz"})


def is_practice_activity_block(block_type: str) -> bool:
    return str(block_type or "").startswith("activity_")


def is_quiz_block(block_type: str) -> bool:
    return str(block_type or "") in _QUIZ_BLOCK_TYPES


def is_knowledge_check_block(block_type: str) -> bool:
    """Feature 2 sequential checkpoint session (trailing pre-assessment)."""
    return str(block_type or "") == "knowledge_check"


def _is_trailing_practice_block(block_type: str) -> bool:
    """Quiz / knowledge_check / activity count as pre-assessment practice."""
    b = str(block_type or "")
    return is_quiz_block(b) or is_knowledge_check_block(b) or is_practice_activity_block(b)


def trailing_practice_before_assessment(content_types: Sequence[str]) -> List[str]:
    """
    Contiguous quiz/knowledge_check/activity blocks immediately before module_assessment.

    Walks backward from the voice call. Checkpoints are skipped (they may sit
    between practice and assessment). Any other block (read, intro, note, …)
    ends the trailing practice window — mid-module quizzes do not count.
    """
    ct = [str(x) for x in content_types]
    if "module_assessment" not in ct:
        return []
    idx = ct.index("module_assessment")
    trail: List[str] = []
    i = idx - 1
    while i >= 0:
        b = ct[i]
        if b.startswith("checkpoint_"):
            i -= 1
            continue
        if _is_trailing_practice_block(b):
            trail.append(b)
            i -= 1
            continue
        break
    trail.reverse()
    return trail


def has_trailing_pre_assessment_practice(content_types: Sequence[str]) -> bool:
    """
    True when practice sits just before the voice call:
    - at least one ``knowledge_check`` (Feature 2 sequential session), or
    - at least one quiz (including legacy ``inline_quiz``), or
    - at least two practice activities (``activity_*``)
    in the contiguous trailing window (not earlier in the module).
    """
    trail = trailing_practice_before_assessment(content_types)
    knowledge_count = sum(1 for b in trail if is_knowledge_check_block(b))
    quiz_count = sum(1 for b in trail if is_quiz_block(b))
    activity_count = sum(1 for b in trail if is_practice_activity_block(b))
    return knowledge_count >= 1 or quiz_count >= 1 or activity_count >= 2


# Back-compat alias used by older call sites / tests.
body_has_pre_assessment_practice = has_trailing_pre_assessment_practice


def ensure_pre_assessment_practice(
    content_types: List[str],
    *,
    practice_type: str = "knowledge_check",
) -> List[str]:
    """
    Guarantee a trailing knowledge-check immediately before voice certification.

    New modules get ``knowledge_check`` (Feature 2 sequential session) by default.
    Pass ``practice_type="quiz"`` for the legacy quiz-only backfill path.
    Existing trailing ``knowledge_check``, ``quiz``, or ≥2 ``activity_*`` blocks
    still satisfy the requirement (left unchanged).

    Mid-module quizzes do not satisfy this — practice must sit last before assessment.
    """
    ct = [str(x) for x in content_types]
    if "module_assessment" not in ct:
        return ct
    if has_trailing_pre_assessment_practice(ct):
        return ct
    idx = ct.index("module_assessment")
    insert = (
        "quiz" if str(practice_type or "").strip() in ("quiz", "inline_quiz") else "knowledge_check"
    )
    ct.insert(idx, insert)
    return ct


def trailing_knowledge_check_quiz_index(content_types: Sequence[str]) -> Optional[int]:
    """
    Index of the trailing pre-assessment block before ``module_assessment``.

    Prefers ``knowledge_check`` (Feature 2); falls back to legacy ``quiz`` /
    ``inline_quiz``. Mid-module quizzes are not returned.
    """
    ct = [str(x) for x in content_types]
    if "module_assessment" not in ct:
        return None
    assess = ct.index("module_assessment")
    i = assess - 1
    quiz_fallback: Optional[int] = None
    while i >= 0:
        b = ct[i]
        if b.startswith("checkpoint_"):
            i -= 1
            continue
        if is_knowledge_check_block(b):
            return i
        if is_quiz_block(b):
            quiz_fallback = i
            i -= 1
            continue
        if is_practice_activity_block(b):
            i -= 1
            continue
        break
    return quiz_fallback


def slugify(text: str, max_len: int = 32) -> str:
    t = re.sub(r"[^a-z0-9]+", "_", (text or "").lower()).strip("_")
    return (t[:max_len] or "module").strip("_")


def pick_module_activity(module_title: str, description: str = "") -> str:
    """
    Heuristic single-activity picker for mid-module pedagogy scaffolding.

    Used by ``build_module_block_flow`` / library persist / custom-module plan when
    the flow needs ONE practice activity in the learning body.

    Pre-assessment knowledge-check is always a trailing ``knowledge_check``
    (Feature 2) or legacy ``quiz`` (see ``ensure_pre_assessment_practice``) —
    this helper is not used for that.
    """
    t = f"{module_title or ''} {description or ''}".lower()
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


def normalize_course_difficulty(difficulty: str) -> str:
    """Wizard difficulty → outline depth multiplier. Unknown values stay standard."""
    key = (difficulty or "standard").strip().lower()
    if key in ("foundational", "standard", "advanced"):
        return key
    return "standard"


def normalize_library_format_pref(format_pref: str) -> str:
    """Wizard ``format`` / ``Generate as`` values → block-flow mode."""
    raw = (format_pref or "mixed").strip().lower()
    if raw in ("quiz", "knowledge_check", "knowledge check"):
        return "quiz"
    if raw in ("roleplay", "practice", "voice", "live_sim"):
        return "roleplay"
    if raw in ("drill", "written", "written_drill"):
        return "drill"
    return "mixed"


def build_module_block_flow_for_format(
    num_lessons: int,
    format_pref: str,
    *,
    activity: Optional[str] = None,
    module_title: str = "",
) -> List[str]:
    """
    Admin-selected practice format from the create-course wizard.

    ``mixed`` keeps Sales Ramp reads + examples + activity + module quiz + voice cert.
    """
    fmt = normalize_library_format_pref(format_pref)
    n = max(1, min(_MAX_LESSONS_PER_MODULE, int(num_lessons or 3)))
    act = activity or pick_module_activity(module_title)

    if fmt == "quiz":
        inner = ["quiz"] * n
        return ["intro", *inner, "complete"]

    if fmt == "roleplay":
        inner = [act] * n
        return ["intro", *inner, "module_assessment", "module_assessment_report", "complete"]

    if fmt == "drill":
        inner = [act] * n
        return ["intro", *inner, "complete"]

    return build_module_block_flow(n, activity=act, module_title=module_title)


def build_module_block_flow(
    num_lessons: int,
    *,
    activity: Optional[str] = None,
    module_title: str = "",
) -> List[str]:
    """
    intro → (lesson read) × N → examples read → activity → quiz → cert → complete.

    Trailing ``quiz`` (5 MCQ module quiz) sits last before voice certification.
    Post-read ``postReadCheck`` checkpoints still nest on each read (Feature 1).
    """
    # Local import avoids circular imports with new_hire_course helpers.
    from app.features.hatch_courses.new_hire_course import ensure_checkpoints_in_content_types

    # Admin-selected lesson count from outline — no artificial cap.
    n = max(2, int(num_lessons or 3))
    act = activity or pick_module_activity(module_title)
    inner: List[str] = []
    for _ in range(n):
        inner.extend(["read"])
    inner.extend(["read"])  # good/bad examples
    # Feature 1: post-read checks nest on read content — do not insert checkpoint_* screens.
    flow_body = ["intro", *inner]
    flow_body = ensure_checkpoints_in_content_types(flow_body)  # no-op; keeps call-site stable
    flow = [*flow_body, act, *PEDAGOGY_SUFFIX]
    return ensure_pre_assessment_practice(flow, practice_type="quiz")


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


def admin_subject_text(
    module_description: str = "",
    module_metadata: Optional[Dict[str, Any]] = None,
) -> str:
    """Admin description + creation brief that generation must treat as the subject."""
    parts: List[str] = []
    desc = (module_description or "").strip()
    if desc:
        parts.append(desc)
    meta = module_metadata if isinstance(module_metadata, dict) else {}
    brief = str(meta.get("creation_brief") or "").strip()
    if brief and brief not in desc:
        parts.append(brief)
    topics = meta.get("lesson_topics")
    if isinstance(topics, list):
        topic_line = "; ".join(str(t).strip() for t in topics if str(t).strip())
        if topic_line:
            parts.append(f"Lesson topics: {topic_line}")
    return "\n\n".join(parts)


def skips_dna_title_bundle(module_metadata: Optional[Dict[str, Any]] = None) -> bool:
    """Custom add-module / wizard courses must not use new-hire DNA title templates."""
    meta = module_metadata if isinstance(module_metadata, dict) else {}
    if meta.get("admin_authored") is True:
        return True
    return meta.get("pedagogy") == PEDAGOGY_MARKER


# Library "Add module" default shell (frontend DEFAULT_MODULE_BLOCK_FLOW).
CUSTOM_ADD_MODULE_BLOCK_FLOW: List[str] = [
    "intro",
    "read",
    "quiz",
    "activity_so_what",
    "module_assessment",
    "module_assessment_report",
    "complete",
]


def is_custom_add_module_shell(
    *,
    description: str = "",
    block_flow: Optional[Sequence[str]] = None,
    module_metadata: Optional[Dict[str, Any]] = None,
) -> bool:
    """True when generate-content should honor the admin description, not a DNA title bundle."""
    if skips_dna_title_bundle(module_metadata):
        return True
    flow = [str(x).strip() for x in (block_flow or []) if str(x).strip()]
    if flow == CUSTOM_ADD_MODULE_BLOCK_FLOW and (description or "").strip():
        return True
    return False


def attach_admin_authored_metadata(
    module_metadata: Optional[Dict[str, Any]],
    *,
    description: str,
) -> Dict[str, Any]:
    """Persist the admin description so generate-content can honor it later."""
    meta = dict(module_metadata) if isinstance(module_metadata, dict) else {}
    desc = (description or "").strip()
    if not desc:
        return meta
    if not str(meta.get("creation_brief") or "").strip():
        meta["creation_brief"] = desc[:12000]
    if meta.get("pedagogy") != PEDAGOGY_MARKER:
        meta["admin_authored"] = True
    return meta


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
    format_pref: str = "mixed",
) -> Dict[str, Any]:
    meta: Dict[str, Any] = {
        "pedagogy": PEDAGOGY_MARKER,
        "creation_brief": (creation_brief or "")[:12000],
        "lesson_topics": lesson_topics[:8],
        "difficulty": (difficulty or "standard")[:32],
        "format_pref": normalize_library_format_pref(format_pref),
    }
    if expectations:
        meta["expectations"] = expectations[:4000]
    return meta
