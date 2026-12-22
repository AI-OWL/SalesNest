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

from app.features.hatch_courses.lesson_sequence import (
    build_lesson_sequence_module_flow,
    flow_uses_lesson_sequence,
)

PEDAGOGY_SUFFIX: List[str] = [
    "module_assessment",
    "module_assessment_report",
    "complete",
]

PEDAGOGY_MARKER = "sales_ramp"

_MAX_LESSONS_PER_MODULE = 6

# Canonical Driver's Ed tail (custom / library modules only).
CANONICAL_RECALL_BLOCK = "knowledge_check"

# Legacy quiz alias (FE adapter maps inline_quiz → quiz).
_QUIZ_BLOCK_TYPES = frozenset({"quiz", "inline_quiz"})

_CHECKPOINT_PREFIX = "checkpoint_"


def is_examples_block_type(block_type: str) -> bool:
    bt = str(block_type or "").strip()
    if bt.endswith("_examples"):
        return True
    return bt in ("read_company_examples", "read_pitch_examples", "read_icp_examples")


def is_practice_intro_block(block_type: str) -> bool:
    return str(block_type or "").endswith("_practice_intro")


def is_module_practice_call_block(block_type: str) -> bool:
    return str(block_type or "").strip() == "module_practice_call"


def is_lesson_read_block(block_type: str) -> bool:
    """Teaching reads — not examples, practice intro, or recall."""
    bt = str(block_type or "").strip()
    if bt == "read":
        return True
    if bt.startswith("read_"):
        if (
            is_examples_block_type(bt)
            or is_practice_intro_block(bt)
            or is_module_practice_call_block(bt)
        ):
            return False
        return True
    return False


def pick_examples_block_type(module_title: str, description: str = "") -> str:
    t = f"{module_title or ''} {description or ''}".lower()
    if any(k in t for k in ("objection", "pushback", "resistance", "price")):
        return "read_objection_examples"
    if any(k in t for k in ("discovery", "question", "qualif")):
        return "read_discovery_examples"
    if any(k in t for k in ("pitch", "opening", "voicemail", "engage")):
        return "read_pitch_examples"
    if any(k in t for k in ("close", "closing", "commit")):
        return "read_close_examples"
    if any(k in t for k in ("solution", "position", "value prop")):
        return "read_solutions_examples"
    if "company" in t:
        return "read_company_examples"
    if any(k in t for k in ("icp", "ideal customer", "prospect")):
        return "read_icp_examples"
    if "follow" in t:
        return "read_followup_examples"
    if "mindset" in t:
        return "read_mindset_examples"
    return "read_pitch_examples"


def pick_practice_intro_block_type(module_title: str, description: str = "") -> str:
    t = f"{module_title or ''} {description or ''}".lower()
    if any(k in t for k in ("objection", "pushback", "resistance", "price")):
        return "read_objection_practice_intro"
    if any(k in t for k in ("discovery", "question")):
        return "read_discovery_practice_intro"
    if any(k in t for k in ("pitch", "opening", "voicemail")):
        return "read_pitch_practice_intro"
    if any(k in t for k in ("close", "closing")):
        return "read_close_practice_intro"
    if "solution" in t or "position" in t:
        return "read_solutions_practice_intro"
    if "follow" in t:
        return "read_followup_practice_intro"
    if "mindset" in t:
        return "read_mindset_practice_intro"
    return "read_pitch_practice_intro"


def find_examples_block_index(block_flow: Sequence[str]) -> Optional[int]:
    for i, bt in enumerate(block_flow):
        if is_examples_block_type(bt):
            return i
    assess = next(
        (i for i, bt in enumerate(block_flow) if bt in ("module_assessment", "knowledge_check")),
        len(block_flow),
    )
    read_indices = [i for i, bt in enumerate(block_flow[:assess]) if bt == "read" and i > 0]
    if len(read_indices) >= 2:
        return read_indices[-1]
    return None


def _extract_flow_parts(content_types: Sequence[str]) -> Dict[str, Any]:
    reads: List[str] = []
    examples: Optional[str] = None
    activities: List[str] = []
    recall: Optional[str] = None
    practice_intro: Optional[str] = None
    for b in content_types:
        if b in ("intro", "complete") or b.startswith(_CHECKPOINT_PREFIX):
            continue
        if b in PEDAGOGY_SUFFIX or b == "module_assessment":
            continue
        if is_examples_block_type(b):
            if examples is None:
                examples = b
            continue
        if is_practice_intro_block(b) or is_module_practice_call_block(b):
            practice_intro = b
            continue
        if is_knowledge_check_block(b) or is_quiz_block(b):
            recall = "knowledge_check" if is_knowledge_check_block(b) else b
            continue
        if is_practice_activity_block(b):
            activities.append(b)
            continue
        if is_lesson_read_block(b):
            reads.append("read")
    return {
        "reads": reads,
        "examples": examples,
        "activities": activities,
        "recall": recall,
        "practice_intro": practice_intro,
    }


def ensure_practice_intro_before_assessment(
    content_types: List[str],
    *,
    module_title: str = "",
    module_description: str = "",
) -> List[str]:
    ct = [str(x) for x in content_types if str(x).strip()]
    if "module_assessment" not in ct:
        return ct
    idx = ct.index("module_assessment")
    prev = ct[idx - 1] if idx > 0 else ""
    if prev == "module_practice_call" or is_practice_intro_block(prev):
        return ct
    ct.insert(idx, "module_practice_call")
    return ct


def ensure_canonical_custom_module_flow(
    content_types: List[str],
    *,
    module_title: str = "",
    module_description: str = "",
    activity: Optional[str] = None,
    num_lesson_reads: Optional[int] = None,
) -> List[str]:
    """
    Normalize custom/library module flows to:
    intro → reads → examples → [activity…] → knowledge_check → module_practice_call → cert → complete.

    Strips mid-module ``checkpoint_*`` screens (post-read checks nest on reads).
    ``lesson_sequence`` flows are left as-is (practice lives inside each lesson).
    """
    raw = [str(x).strip() for x in content_types if str(x).strip()]
    if flow_uses_lesson_sequence(raw):
        return ensure_pre_assessment_practice(raw, practice_type=CANONICAL_RECALL_BLOCK)
    raw = [x for x in raw if not x.startswith(_CHECKPOINT_PREFIX)]

    parts = _extract_flow_parts(raw)
    n = max(2, int(num_lesson_reads or 0) or len(parts["reads"]) or 2)
    n = min(_MAX_LESSONS_PER_MODULE, n)
    reads = parts["reads"] if parts["reads"] else ["read"] * n
    if all(r == "read" for r in reads):
        reads = ["read"] * max(n, len(reads))

    examples = parts["examples"] or pick_examples_block_type(module_title, module_description)
    acts = list(parts["activities"])
    if not acts:
        acts = [activity or pick_module_activity(module_title, module_description)]
    recall = CANONICAL_RECALL_BLOCK
    practice_slot = (
        "module_practice_call"
        if parts["practice_intro"] == "module_practice_call" or not parts["practice_intro"]
        else parts["practice_intro"]
    )
    if not is_module_practice_call_block(practice_slot) and is_practice_intro_block(practice_slot):
        practice_slot = "module_practice_call"

    flow = [
        "intro",
        *reads,
        examples,
        *acts,
        recall,
        practice_slot,
        *PEDAGOGY_SUFFIX,
    ]
    flow = ensure_pre_assessment_practice(flow, practice_type=CANONICAL_RECALL_BLOCK)
    return ensure_practice_intro_before_assessment(
        flow,
        module_title=module_title,
        module_description=module_description,
    )


def validate_canonical_custom_tail(block_flow: Sequence[str], module_title: str = "") -> None:
    """Raise ValueError when the tail diverges from the canonical certification path."""
    ct = list(block_flow)
    if len(ct) < 8 or ct[0] != "intro" or ct[-1] != "complete":
        raise ValueError(
            f"Module {module_title!r}: flow must start with intro and end with complete"
        )
    if ct[-3:] != ["module_assessment", "module_assessment_report", "complete"]:
        raise ValueError(
            f"Module {module_title!r}: must end with "
            "module_assessment → module_assessment_report → complete"
        )
    if not (is_module_practice_call_block(ct[-4]) or is_practice_intro_block(ct[-4])):
        raise ValueError(f"Module {module_title!r}: missing module_practice_call before assessment")
    if not (is_knowledge_check_block(ct[-5]) or is_quiz_block(ct[-5])):
        raise ValueError(f"Module {module_title!r}: missing knowledge_check before practice slot")
    if find_examples_block_index(ct) is None:
        raise ValueError(f"Module {module_title!r}: missing examples block")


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
        if b.startswith(_CHECKPOINT_PREFIX):
            i -= 1
            continue
        if is_practice_intro_block(b) or is_module_practice_call_block(b):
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
    lesson_sequence_enabled: bool = False,
) -> List[str]:
    """
    Admin-selected practice format from the create-course wizard.

    ``mixed`` builds one structured ``lesson_sequence`` per lesson (context → core
    knowledge → why it matters → guided → open practice → check) + knowledge check +
    voice cert. With ``lesson_sequence`` disabled it keeps Sales Ramp reads + examples +
    activity + module quiz + voice cert.
    """
    fmt = normalize_library_format_pref(format_pref)
    n = max(1, min(_MAX_LESSONS_PER_MODULE, int(num_lessons or 3)))
    act = activity or pick_module_activity(module_title)

    if fmt == "mixed" and lesson_sequence_enabled:
        return build_lesson_sequence_module_flow(n, max_lessons=_MAX_LESSONS_PER_MODULE)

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
    module_description: str = "",
) -> List[str]:
    """
    Canonical custom module shell (new modules only):
    intro → reads → examples → activity → knowledge_check → practice_intro → cert → complete.
    """
    n = max(2, min(_MAX_LESSONS_PER_MODULE, int(num_lessons or 3)))
    act = activity or pick_module_activity(module_title, module_description)
    return ensure_canonical_custom_module_flow(
        [],
        module_title=module_title,
        module_description=module_description,
        activity=act,
        num_lesson_reads=n,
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
    "read",
    "read_pitch_examples",
    "activity_so_what",
    "knowledge_check",
    "module_practice_call",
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
    bt = block_flow[block_index] if block_index < len(block_flow) else ""
    if is_examples_block_type(bt):
        return "examples"
    read_indices = [i for i, b in enumerate(block_flow) if is_lesson_read_block(b) or (b == "read")]
    if block_index not in read_indices and bt != "read":
        return "other"
    if block_index not in read_indices:
        return "other"
    pos = read_indices.index(block_index)
    ex_idx = find_examples_block_index(block_flow)
    if ex_idx is not None and block_index == ex_idx:
        return "examples"
    if ex_idx is None and pos == len(read_indices) - 1:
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
