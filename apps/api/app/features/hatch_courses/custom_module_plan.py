"""Plan custom Add-module structure from admin copy + condensed sibling course material."""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence
from uuid import UUID

from app.features.hatch_courses.course_pedagogy import (
    CUSTOM_ADD_MODULE_BLOCK_FLOW,
    PEDAGOGY_SUFFIX,
    pick_module_activity,
)

logger = logging.getLogger(__name__)

# Cap so 5–10 sibling modules stay well under a typical planner prompt budget.
MAX_SIBLING_MODULES = 10
MAX_CHARS_PER_SIBLING = 420
MAX_COURSE_CONTEXT_CHARS = 4500
MIN_DESCRIPTION_CHARS_FOR_CUSTOM_FLOW = 40

_REVIEW_HINTS = (
    "what they learned",
    "what they've learned",
    "what they have learned",
    "test reps",
    "test them",
    "knowledge check",
    "capstone",
    "recap",
    "review",
    "assess",
    "assessment of",
    "different tests",
    "quizzes",
    "activities to test",
    "test on",
)

# Explicit "no teaching content" — stronger than generic review/test language.
# Matched as substrings on the lowercased title+description blob.
_TEACHING_EXCLUDED_HINTS = (
    "only tests",
    "only test",
    "only quizzes",
    "only quiz",
    "tests only",
    "test only",
    "quizzes only",
    "quiz only",
    "just tests",
    "just test",
    "just quizzes",
    "just quiz",
    "just assess",
    "just assessment",
    "assessment only",
    "assess only",
    "assessments only",
    "no teaching",
    "without teaching",
    "don't teach",
    "do not teach",
    "dont teach",
    "no new teaching",
    "no new content",
    "don't teach new",
    "do not teach new",
    "no learn",
    "no lesson",
    "skip teaching",
    "skip the learn",
    "skip learn",
    "no read",
    "without any teaching",
    "exclusively tests",
    "exclusively quizzes",
    "nothing but tests",
    "nothing but quizzes",
    "contain only tests",
    "contains only tests",
    "only contain tests",
    "only contains tests",
    "only include tests",
    "only includes tests",
    "should only contain tests",
    "should only have tests",
    "should only include tests",
)

_NO_INTRO_HINTS = (
    "no intro",
    "skip intro",
    "without intro",
    "don't include intro",
    "do not include intro",
    "dont include intro",
    "no framing",
    "skip framing",
    "without framing",
)

_ACTIVITY_LABELS = {
    "activity_so_what": "Practice: So What (feature to value)",
    "activity_objection_autopsy": "Practice: objection autopsy",
    "activity_linkedin_autopsy": "Practice: discovery from a profile",
    "activity_pitch_judge": "Practice: pitch judge",
    "activity_personality_jukebox": "Practice: personality / ICP",
    "activity_push_or_pause": "Practice: push or pause (close)",
    "activity_wire_tap": "Practice: follow-up / pipeline",
    "activity_qualification_funnel": "Practice: qualification",
}

_KIND_LABELS = {
    "intro": "Intro",
    "read": "Learn",
    "quiz": "Quiz",
    "module_assessment": "Voice certification",
    "module_assessment_report": "Certification debrief",
    "complete": "Done",
}


def pick_activity_from_copy(title: str, description: str = "") -> str:
    """Activity type from title + description (description wins on conflict)."""
    return pick_module_activity(title or "", description=description or "")


def description_is_review_or_test(title: str, description: str) -> bool:
    blob = f"{title or ''} {description or ''}".lower()
    return any(h in blob for h in _REVIEW_HINTS) or (
        "test" in blob and any(w in blob for w in ("learned", "course", "module", "reps"))
    )


def description_excludes_teaching(title: str, description: str) -> bool:
    """True when the admin explicitly wants assessment/tests with no Learn content."""
    blob = f"{title or ''} {description or ''}".lower()
    if any(h in blob for h in _TEACHING_EXCLUDED_HINTS):
        return True
    # "only … tests/quizzes" with intervening words (e.g. "only contain tests")
    if "only" in blob and any(w in blob for w in ("test", "quiz", "assess")):
        if any(
            w in blob
            for w in (
                "teach",
                "teaching",
                "lesson",
                "learn",
                "new content",
                "no teach",
                "without teach",
            )
        ):
            return True
        # "module should only have quizzes/tests" without also asking to teach
        if any(
            phrase in blob
            for phrase in (
                "only have test",
                "only have quiz",
                "only has test",
                "only has quiz",
                "only be test",
                "only be quiz",
                "only be an assess",
                "purely assess",
                "pure assessment",
                "purely a test",
                "purely tests",
                "purely quizzes",
            )
        ):
            return True
    return False


def description_excludes_intro(title: str, description: str) -> bool:
    blob = f"{title or ''} {description or ''}".lower()
    return any(h in blob for h in _NO_INTRO_HINTS)


def description_too_thin_to_plan(description: str) -> bool:
    return len((description or "").strip()) < MIN_DESCRIPTION_CHARS_FOR_CUSTOM_FLOW


def _flatten_strings(value: Any, *, limit: int = 8) -> List[str]:
    out: List[str] = []

    def walk(node: Any) -> None:
        if len(out) >= limit:
            return
        if isinstance(node, str):
            t = node.strip()
            if t and len(t) > 12:
                out.append(t[:220])
            return
        if isinstance(node, dict):
            for key in (
                "text",
                "body",
                "question",
                "subtitle",
                "featurePrompt",
                "scenarioBrief",
                "label",
            ):
                if key in node:
                    walk(node.get(key))
            for nested in ("moments", "questions", "learnItems", "objectives", "items"):
                if nested in node:
                    walk(node.get(nested))
            return
        if isinstance(node, list):
            for item in node[:6]:
                walk(item)

    walk(value)
    return out[:limit]


def condense_block_points(block_type: str, title: Optional[str], content: Any) -> List[str]:
    """Short learning points from a stored Hatch screen (not full verbatim copy)."""
    points: List[str] = []
    titled = (title or "").strip()
    if titled and titled.lower() not in {block_type, "intro", "read", "quiz"}:
        points.append(titled)
    bt = (block_type or "").lower()
    if not isinstance(content, dict):
        return points[:4]
    if bt.startswith("read") or bt == "intro":
        points.extend(_flatten_strings(content, limit=4))
    elif "quiz" in bt:
        qs = content.get("questions")
        if isinstance(qs, list):
            for q in qs[:3]:
                if isinstance(q, dict):
                    stem = str(q.get("question") or "").strip()
                    if stem:
                        points.append(stem[:180])
        else:
            points.extend(_flatten_strings(content, limit=3))
    else:
        points.extend(_flatten_strings(content, limit=3))
    # Dedupe while preserving order
    seen = set()
    uniq: List[str] = []
    for p in points:
        key = p.lower()
        if key in seen:
            continue
        seen.add(key)
        uniq.append(p)
    return uniq[:4]


def summarize_sibling_module(module: Any) -> str:
    title = str(
        getattr(module, "title", None)
        or (module.get("title") if isinstance(module, dict) else "")
        or "Module"
    ).strip()
    desc = str(
        getattr(module, "description", None)
        or (module.get("description") if isinstance(module, dict) else "")
        or ""
    ).strip()
    blocks = list(getattr(module, "content_blocks", None) or [])
    if not blocks and isinstance(module, dict):
        blocks = list(module.get("content_blocks") or [])
    points: List[str] = []
    if desc:
        points.append(desc[:240])
    for block in blocks:
        bt = str(
            getattr(block, "block_type", None)
            or (block.get("block_type") if isinstance(block, dict) else "")
            or ""
        )
        if bt in {"complete", "module_assessment_report"}:
            continue
        btitle = (
            getattr(block, "title", None) if not isinstance(block, dict) else block.get("title")
        )
        content = (
            getattr(block, "content", None) if not isinstance(block, dict) else block.get("content")
        )
        extracted = condense_block_points(bt, btitle, content)
        for p in extracted:
            if desc and p[:80].lower() in desc.lower():
                continue
            if p.strip().lower() == title.lower():
                continue
            points.append(p)
            if len(points) >= 6:
                break
        if len(points) >= 6:
            break
    body = " | ".join(p.replace("\n", " ").strip() for p in points if p.strip())[
        : MAX_CHARS_PER_SIBLING - len(title) - 8
    ]
    line = f"- {title}: {body}" if body else f"- {title}"
    return line[:MAX_CHARS_PER_SIBLING]


@dataclass
class CoursePriorMaterial:
    course_title: str
    sibling_count: int
    text: str
    char_count: int
    sibling_titles: List[str] = field(default_factory=list)


def build_course_prior_material(
    course_title: str,
    modules: Sequence[Any],
    *,
    exclude_module_id: Optional[UUID] = None,
) -> CoursePriorMaterial:
    """Condensed 'what this course already covered' for planner/writer prompts."""
    lines: List[str] = []
    titles: List[str] = []
    count = 0
    for mod in modules:
        mid = getattr(mod, "id", None) if not isinstance(mod, dict) else mod.get("id")
        if exclude_module_id is not None and mid is not None and str(mid) == str(exclude_module_id):
            continue
        count += 1
        if len(lines) >= MAX_SIBLING_MODULES:
            continue
        titles.append(
            str(
                getattr(mod, "title", None)
                or (mod.get("title") if isinstance(mod, dict) else "")
                or "Module"
            )
        )
        lines.append(summarize_sibling_module(mod))
    header = f"COURSE TITLE: {(course_title or 'Untitled course').strip()}"
    body = "\n".join(lines)
    text = f"{header}\nWHAT THIS COURSE HAS ALREADY COVERED:\n{body}" if body else header
    if len(text) > MAX_COURSE_CONTEXT_CHARS:
        text = text[: MAX_COURSE_CONTEXT_CHARS - 1] + "…"
    return CoursePriorMaterial(
        course_title=(course_title or "").strip(),
        sibling_count=count,
        text=text,
        char_count=len(text),
        sibling_titles=titles[:MAX_SIBLING_MODULES],
    )


def load_course_prior_material(
    db,
    course_id: UUID,
    *,
    exclude_module_id: Optional[UUID] = None,
) -> CoursePriorMaterial:
    from sqlalchemy.orm import joinedload

    from app.models.hatch_courses import HatchCourse
    from app.models.hatch_modules import HatchModule

    course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
    title = (course.title or "") if course else ""
    modules = (
        db.query(HatchModule)
        .options(joinedload(HatchModule.content_blocks))
        .filter(HatchModule.course_id == course_id)
        .order_by(HatchModule.order_index.asc())
        .all()
    )
    return build_course_prior_material(title, modules, exclude_module_id=exclude_module_id)


@dataclass
class CustomModuleStructurePlan:
    block_flow: List[str]
    preview_lines: List[str]
    rationale: str
    used_fallback: bool
    quiz_topics: List[str] = field(default_factory=list)


def preview_line_for_block(block_type: str, *, quiz_topics: Sequence[str], quiz_index: int) -> str:
    if block_type.startswith("activity_"):
        return _ACTIVITY_LABELS.get(block_type, f"Practice: {block_type.replace('_', ' ')}")
    if block_type == "quiz":
        topic = quiz_topics[quiz_index] if quiz_index < len(quiz_topics) else ""
        if topic:
            return f"Quiz covering {topic}"
        return "Quiz"
    return _KIND_LABELS.get(block_type, block_type.replace("_", " "))


def _ensure_suffix(
    flow: List[str],
    *,
    include_intro: bool = True,
    module_title: str = "",
    module_description: str = "",
    canonical: bool = True,
) -> List[str]:
    core = [b for b in flow if b not in PEDAGOGY_SUFFIX and b != "intro"]
    if include_intro:
        core = ["intro", *core] if core else ["intro"]
    if not canonical:
        from app.features.hatch_courses.course_pedagogy import ensure_pre_assessment_practice

        return ensure_pre_assessment_practice([*core, *PEDAGOGY_SUFFIX])

    from app.features.hatch_courses.course_pedagogy import ensure_canonical_custom_module_flow

    return ensure_canonical_custom_module_flow(
        core,
        module_title=module_title,
        module_description=module_description,
    )


def _quiz_topics_from_siblings(sibling_titles: Sequence[str], quiz_count: int) -> List[str]:
    titles = [t.strip() for t in sibling_titles if t.strip()]
    if not titles:
        return ["earlier modules in this course"] * quiz_count
    if quiz_count == 1:
        return [", ".join(titles[:3])]
    topics: List[str] = []
    chunk = max(1, (len(titles) + quiz_count - 1) // quiz_count)
    for i in range(quiz_count):
        slice_titles = titles[i * chunk : (i + 1) * chunk] or titles[-1:]
        topics.append(", ".join(slice_titles[:3]))
    return topics


def plan_custom_module_structure(
    *,
    title: str,
    description: str,
    prior: Optional[CoursePriorMaterial] = None,
) -> CustomModuleStructurePlan:
    """
    Decide block_flow from admin copy + sibling titles.

    Heuristic (no LLM) so preview is instant and testable. DEFAULT 7-step shell
    is used when the description is too short to plan confidently.
    """
    prior = prior or CoursePriorMaterial("", 0, "", 0, [])
    desc = (description or "").strip()
    title_s = (title or "").strip()

    if description_too_thin_to_plan(desc) and not description_is_review_or_test(title_s, desc):
        flow = list(CUSTOM_ADD_MODULE_BLOCK_FLOW)
        return CustomModuleStructurePlan(
            block_flow=flow,
            preview_lines=[preview_line_for_block(b, quiz_topics=[], quiz_index=0) for b in flow],
            rationale="Description is too short to plan a custom shape. Using the standard 7-screen Hatch shell.",
            used_fallback=True,
        )

    activity = pick_activity_from_copy(title_s, desc)
    siblings = prior.sibling_titles
    include_intro = not description_excludes_intro(title_s, desc)
    teaching_excluded = description_excludes_teaching(title_s, desc)

    if description_is_review_or_test(title_s, desc) or teaching_excluded:
        quiz_n = 1
        if prior.sibling_count >= 2 or "tests" in desc.lower() or "quizzes" in desc.lower():
            quiz_n = 2
        if prior.sibling_count >= 5 or "different tests" in desc.lower():
            quiz_n = 3
        quiz_n = min(3, max(1, quiz_n))
        quiz_topics = _quiz_topics_from_siblings(siblings, quiz_n)

        # Assessment-only: no Learn/Example. Keep a short intro for framing unless
        # the admin also asked to skip intro. Practice activities only if they
        # explicitly asked for activities (otherwise quizzes + cert only).
        if teaching_excluded:
            inner = ["quiz"] * quiz_n
            if "activit" in desc.lower():
                inner.append(activity)
            flow = _ensure_suffix(
                inner,
                include_intro=include_intro,
                module_title=title_s,
                module_description=desc,
                canonical=False,
            )
            preview = []
            qi = 0
            for b in flow:
                if b == "quiz":
                    preview.append(
                        preview_line_for_block(b, quiz_topics=quiz_topics, quiz_index=qi)
                    )
                    qi += 1
                elif b == "intro":
                    preview.append("Intro: what this readiness check covers")
                else:
                    preview.append(preview_line_for_block(b, quiz_topics=quiz_topics, quiz_index=0))
            covered = ", ".join(siblings[:4]) or "earlier modules"
            return CustomModuleStructurePlan(
                block_flow=flow,
                preview_lines=preview,
                rationale=(
                    f"Assessment-only module: quizzes against this course ({covered}"
                    f"{'…' if len(siblings) > 4 else ''}) with no new Learn/Example content."
                ),
                used_fallback=False,
                quiz_topics=quiz_topics,
            )

        # Normal review: brief Learn framing is useful before quizzes/practice.
        inner = ["read"]
        inner.extend(["quiz"] * quiz_n)
        inner.append(activity)
        blob = desc.lower()
        if "activit" in blob and prior.sibling_count >= 1:
            second = pick_activity_from_copy("", " ".join(siblings))
            if second == activity:
                second = (
                    "activity_so_what"
                    if activity != "activity_so_what"
                    else "activity_push_or_pause"
                )
            inner.append(second)
        flow = _ensure_suffix(
            inner,
            include_intro=include_intro,
            module_title=title_s,
            module_description=desc,
            canonical=False,
        )
        preview = []
        qi = 0
        for b in flow:
            if b == "quiz":
                preview.append(preview_line_for_block(b, quiz_topics=quiz_topics, quiz_index=qi))
                qi += 1
            elif b == "read":
                preview.append("Learn: how this check uses what the course already taught")
            else:
                preview.append(preview_line_for_block(b, quiz_topics=quiz_topics, quiz_index=0))
        covered = ", ".join(siblings[:4]) or "earlier modules"
        return CustomModuleStructurePlan(
            block_flow=flow,
            preview_lines=preview,
            rationale=(
                f"Review module: quizzes and practice against this course ({covered}"
                f"{'…' if len(siblings) > 4 else ''}), not a generic coaching shell."
            ),
            used_fallback=False,
            quiz_topics=quiz_topics,
        )

    from app.features.hatch_courses.course_pedagogy import build_module_block_flow

    flow = build_module_block_flow(
        2,
        activity=activity,
        module_title=title_s,
        module_description=desc,
    )
    if not include_intro and flow and flow[0] == "intro":
        flow = flow[1:]
    preview = []
    for i, b in enumerate(flow):
        if b == "read" and flow[: i + 1].count("read") == 1:
            preview.append("Learn: core skill")
        elif b == "read":
            preview.append("Learn: examples (strong vs weak)")
        else:
            preview.append(preview_line_for_block(b, quiz_topics=siblings[:1], quiz_index=0))
    extra = (
        f" Will build on {', '.join(siblings[:3])} without repeating those lessons."
        if siblings
        else ""
    )
    return CustomModuleStructurePlan(
        block_flow=flow,
        preview_lines=preview,
        rationale=f"Teaching module from the admin description.{extra}",
        used_fallback=False,
        quiz_topics=siblings[:1],
    )


def flows_equal(a: Sequence[str], b: Sequence[str]) -> bool:
    return [str(x) for x in a] == [str(x) for x in b]
