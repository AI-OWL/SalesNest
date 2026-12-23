"""LLM outline for SalesNest library: multi-module course from user content + Company Information context.

Uses a two-call pattern: (1) compact skeleton of modules, (2) lesson lists only — smaller JSON per step.
"""

from __future__ import annotations

import json
import logging
import re
from typing import Any, Dict, List, Optional, Tuple

from app.features.company_dna.crm_intelligence import format_wire_crm_supplement
from app.features.company_dna.dna_generation_context import build_generation_context_from_wire
from app.features.company_dna.library_course_grounding import SOURCE_PRIORITY as _DNA_PRIMARY
from app.features.company_dna.rag_supplement import fetch_rag_context_for_course
from app.features.company_dna.schemas import (
    CompanyDnaWire,
    LibraryCourseGenResponse,
    LibraryCourseLessonOutline,
    LibraryCourseModuleOutline,
)
from app.features.hatch_admin.doc_extract import extract_text
from app.features.hatch_ai.llm import openai_chat_json
from app.features.hatch_courses.course_pedagogy import (
    normalize_course_difficulty,
    normalize_library_format_pref,
)
from app.lib.human_copy import humanize_course_label
from app.prompts.loader import render_prompt

logger = logging.getLogger(__name__)

_ALLOWED_LESSON_TYPES = frozenset({"voice_drill", "ai_scored", "reading"})
_MAX_MODULES = 16
_MAX_LESSONS_PER_MODULE = 6

# Grounded outline temps (aligned with wizard improve/suggest; not high-creativity).
_OUTLINE_ONE_SHOT_TEMP = 0.22
_OUTLINE_SKELETON_TEMP = 0.25
_OUTLINE_FILL_TEMP = 0.22


def _parse_scope_from_brief(
    wizard_brief: str,
) -> Tuple[Optional[int], Optional[int], Optional[int]]:
    """Parse ``N modules · M lessons each · K min/lesson`` from the wizard brief."""
    m = re.search(
        r"(\d+)\s*modules?\s*[·•\-]\s*(\d+)\s*lessons?\s*each\s*[·•\-]\s*(\d+)\s*min",
        wizard_brief or "",
        re.I,
    )
    if not m:
        return None, None, None
    try:
        return int(m.group(1)), int(m.group(2)), int(m.group(3))
    except (TypeError, ValueError):
        return None, None, None


def _resolve_scope(
    wizard_brief: str,
    num_modules: Optional[int],
    lessons_per_module: Optional[int],
    duration_per_lesson: Optional[int],
) -> Tuple[Optional[int], Optional[int], Optional[int]]:
    parsed_nm, parsed_lpm, parsed_dpl = _parse_scope_from_brief(wizard_brief)
    nm = num_modules if num_modules is not None else parsed_nm
    lpm = lessons_per_module if lessons_per_module is not None else parsed_lpm
    dpl = duration_per_lesson if duration_per_lesson is not None else parsed_dpl
    if nm is not None:
        nm = max(1, min(_MAX_MODULES, nm))
    if lpm is not None:
        lpm = max(1, min(_MAX_LESSONS_PER_MODULE, lpm))
    if dpl is not None:
        dpl = max(5, min(30, dpl))
    return nm, lpm, dpl


def _difficulty_prompt_block(difficulty: str) -> str:
    key = normalize_course_difficulty(difficulty)
    if key == "foundational":
        return (
            "DIFFICULTY (depth multiplier): foundational. One idea per lesson, define terms, "
            "and use simple calls from Company Information. Assume no prior knowledge of this company."
        )
    if key == "advanced":
        return (
            "DIFFICULTY (depth multiplier): advanced. Skip definitions. Use stacked objections, "
            "competitive pressure, and multi-stakeholder calls from Company Information. "
            "The learner applies judgment, not recited steps."
        )
    return (
        "DIFFICULTY (depth multiplier): standard. Assume basic sales fluency and teach "
        "company-specific application with realistic objections from Company Information."
    )


def _format_pref_prompt_block(format_pref: str) -> str:
    fmt = normalize_library_format_pref(format_pref)
    if fmt == "quiz":
        return (
            "FORMAT (practice mix multiplier): knowledge checks only. "
            "Every lesson topic is a fact or distinction the learner must recall from Company Information. "
            "Do not design live-call or written-response lessons."
        )
    if fmt == "roleplay":
        return (
            "FORMAT (practice mix multiplier): each lesson still follows the interactive journey, "
            "and the practice stage is a live voice conversation with this company's buyer."
        )
    if fmt == "drill":
        return (
            "FORMAT (practice mix multiplier): written drills only. "
            "Every lesson topic is a short written response the learner would send or say, using Company Information."
        )
    return (
        "FORMAT (practice mix multiplier): mix knowledge checks, live practice, and written drills. "
        "Across the course, lesson topics must cover recall, a live call, and a written response. "
        "All scenarios come from Company Information."
    )


def _scope_prompt_block(
    num_modules: Optional[int],
    lessons_per_module: Optional[int],
    duration_per_lesson: Optional[int],
) -> str:
    if num_modules is None and lessons_per_module is None and duration_per_lesson is None:
        return ""
    parts: List[str] = []
    if num_modules is not None:
        parts.append(f"EXACTLY {num_modules} modules (no more, no fewer)")
    if lessons_per_module is not None:
        parts.append(f"EXACTLY {lessons_per_module} lesson topics per module")
    if duration_per_lesson is not None:
        parts.append(f"about {duration_per_lesson} minutes per lesson")
    return (
        "ADMIN SCOPE (length multiplier, mandatory): "
        + "; ".join(parts)
        + ". These counts set course length only. Fill them from Company Information. "
        "Do not add modules or generic filler to cover everything."
    )


def _clip(s: str | None, n: int) -> str:
    t = (s or "").strip()
    if len(t) <= n:
        return t
    return t[: n - 1] + "…"


def _dna_context_block(wire: CompanyDnaWire) -> str:
    """Full DNA + web + documents + CRM context for curriculum generation."""
    base = build_generation_context_from_wire(wire)
    icp = wire.icp
    crm_extra = format_wire_crm_supplement(
        deal_size_avg=wire.deal_size_avg,
        sales_cycle_days=wire.sales_cycle_days,
        winning_patterns=wire.winning_patterns,
    )
    if crm_extra and crm_extra not in base:
        return base + "\n\n" + crm_extra
    if wire.health_scores and getattr(wire.health_scores, "overall", 0):
        return base + f"\n\nDNA completeness score: {wire.health_scores.overall}%"
    return base


_LESSON_TITLE_PREFIX = re.compile(r"^\s*lesson\s*(topic|\d+)?\s*:\s*", re.IGNORECASE)


def _normalize_lesson(
    raw: Dict[str, Any],
    idx: int,
    *,
    default_duration: int = 8,
) -> LibraryCourseLessonOutline:
    title = humanize_course_label(str(raw.get("title") or f"Lesson {idx + 1}"))[:200]
    title = _LESSON_TITLE_PREFIX.sub("", title).strip() or f"Lesson {idx + 1}"
    t = str(raw.get("type") or "voice_drill").strip()
    if t not in _ALLOWED_LESSON_TYPES:
        t = "voice_drill"
    try:
        dur = int(raw.get("duration_minutes") or default_duration)
    except (TypeError, ValueError):
        dur = default_duration
    dur = max(3, min(45, dur))
    try:
        order = int(raw.get("order") or idx)
    except (TypeError, ValueError):
        order = idx
    return LibraryCourseLessonOutline(title=title, type=t, duration_minutes=dur, order=order)


def _default_lessons(
    count: int = 3,
    *,
    duration_minutes: int = 8,
) -> List[LibraryCourseLessonOutline]:
    templates = (
        ("Warm-up practice", "voice_drill"),
        ("Applied scenario", "ai_scored"),
        ("Read & reflect", "reading"),
        ("Live-call drill", "voice_drill"),
        ("Scenario review", "ai_scored"),
        ("Key takeaways", "reading"),
    )
    out: List[LibraryCourseLessonOutline] = []
    for i in range(max(1, min(_MAX_LESSONS_PER_MODULE, count))):
        title, lesson_type = templates[i % len(templates)]
        out.append(
            LibraryCourseLessonOutline(
                title=title,
                type=lesson_type,
                duration_minutes=duration_minutes,
                order=i,
            )
        )
    return out


def _normalize_module(
    raw: Dict[str, Any],
    idx: int,
    *,
    default_lessons: int = 3,
    default_duration: int = 8,
) -> LibraryCourseModuleOutline | None:
    title = humanize_course_label(str(raw.get("title") or ""))
    if not title:
        return None
    desc = humanize_course_label(str(raw.get("description") or ""))[:2000]
    lessons_raw = raw.get("lessons") or []
    if not isinstance(lessons_raw, list):
        lessons_raw = []
    lessons: List[LibraryCourseLessonOutline] = []
    for i, lr in enumerate(lessons_raw[:_MAX_LESSONS_PER_MODULE]):
        if isinstance(lr, dict):
            lessons.append(_normalize_lesson(lr, i, default_duration=default_duration))
    if not lessons:
        lessons = _default_lessons(default_lessons, duration_minutes=default_duration)
    return LibraryCourseModuleOutline(title=title[:200], description=desc, lessons=lessons)


def _ensure_min_modules(
    course_title: str, modules: List[LibraryCourseModuleOutline]
) -> List[LibraryCourseModuleOutline]:
    if len(modules) >= 2:
        return modules
    ct = (course_title or "Program").strip()[:80] or "Program"
    if len(modules) == 1:
        second = _normalize_module(
            {
                "title": f"{ct}: reinforcement",
                "description": "Extra practice to lock in habits from the first module.",
                "lessons": [],
            },
            1,
        )
        if second:
            return [modules[0], second]
    a = _normalize_module({"title": f"{ct}: foundations", "description": "", "lessons": []}, 0)
    b = _normalize_module({"title": f"{ct}: application", "description": "", "lessons": []}, 1)
    if a and b:
        return [a, b]
    return modules


def _enforce_lesson_count(
    lessons: List[LibraryCourseLessonOutline],
    target: int,
    duration: int,
    module_title: str,
) -> List[LibraryCourseLessonOutline]:
    trimmed = lessons[:target]
    out: List[LibraryCourseLessonOutline] = []
    for i, lesson in enumerate(trimmed):
        out.append(lesson.model_copy(update={"order": i, "duration_minutes": duration}))
    while len(out) < target:
        n = len(out) + 1
        out.append(
            LibraryCourseLessonOutline(
                title=f"{module_title}: practice {n}"[:200],
                type="reading",
                duration_minutes=duration,
                order=len(out),
            )
        )
    return out


def _pad_module(
    course_title: str,
    idx: int,
    lessons_per: int,
    duration: int,
) -> LibraryCourseModuleOutline:
    ct = (course_title or "Program").strip()[:60] or "Program"
    title = f"{ct}: module {idx + 1}"
    return LibraryCourseModuleOutline(
        title=title[:200],
        description=f"Continued practice for {ct}.",
        lessons=_enforce_lesson_count([], lessons_per, duration, title),
    )


def _enforce_scope(
    response: LibraryCourseGenResponse,
    *,
    num_modules: Optional[int],
    lessons_per_module: Optional[int],
    duration_per_lesson: Optional[int],
) -> LibraryCourseGenResponse:
    if num_modules is None and lessons_per_module is None and duration_per_lesson is None:
        return response

    modules = list(response.modules)
    duration = duration_per_lesson or 10
    lessons_target = lessons_per_module or (
        len(modules[0].lessons) if modules and modules[0].lessons else 3
    )

    if num_modules is not None:
        if len(modules) > num_modules:
            modules = modules[:num_modules]
        while len(modules) < num_modules:
            modules.append(
                _pad_module(response.course_title, len(modules), lessons_target, duration)
            )

    if lessons_per_module is not None or duration_per_lesson is not None:
        modules = [
            mod.model_copy(
                update={
                    "lessons": _enforce_lesson_count(
                        mod.lessons, lessons_target, duration, mod.title
                    )
                }
            )
            for mod in modules
        ]

    return response.model_copy(update={"modules": modules})


def _coerce_response(
    parsed: Dict[str, Any],
    *,
    max_modules: int = _MAX_MODULES,
    default_lessons: int = 3,
    default_duration: int = 8,
) -> LibraryCourseGenResponse:
    ct = humanize_course_label(
        str(parsed.get("course_title") or parsed.get("title") or "Generated course")
    )[:240]
    cd = humanize_course_label(
        str(parsed.get("course_description") or parsed.get("description") or "")
    )[:2000]
    mods_raw = parsed.get("modules") or []
    if not isinstance(mods_raw, list):
        mods_raw = []
    modules: List[LibraryCourseModuleOutline] = []
    cap = max(1, min(_MAX_MODULES, max_modules))
    for i, m in enumerate(mods_raw[:cap]):
        if isinstance(m, dict):
            nm = _normalize_module(
                m,
                i,
                default_lessons=default_lessons,
                default_duration=default_duration,
            )
            if nm:
                modules.append(nm)
    modules = _ensure_min_modules(ct, modules)
    from app.features.hatch_courses.universal_curriculum import classify_outline_modules

    modules = classify_outline_modules(modules)
    return LibraryCourseGenResponse(course_title=ct, course_description=cd, modules=modules)


def _coerce_skeleton(
    parsed: Any,
    *,
    max_modules: int = _MAX_MODULES,
) -> tuple[str, str, List[Dict[str, Any]]]:
    if not isinstance(parsed, dict):
        return "", "", []
    ct = str(parsed.get("course_title") or parsed.get("title") or "").strip()[:240]
    cd = str(parsed.get("course_description") or parsed.get("description") or "").strip()[:2000]
    mods_raw = parsed.get("modules") or []
    if not isinstance(mods_raw, list):
        mods_raw = []
    skeleton: List[Dict[str, Any]] = []
    cap = max(1, min(_MAX_MODULES, max_modules))
    for m in mods_raw[:cap]:
        if not isinstance(m, dict):
            continue
        title = str(m.get("title") or "").strip()
        if not title:
            continue
        skeleton.append(
            {"title": title[:200], "description": str(m.get("description") or "").strip()[:2000]}
        )
    from app.features.hatch_courses.universal_curriculum import classify_skeleton

    return ct, cd, classify_skeleton(skeleton)


def _default_skeleton(wire: CompanyDnaWire, meta: Dict[str, Any], head: str) -> Dict[str, Any]:
    cn = (wire.company_name or "Team").strip()[:60] or "Team"
    hint = (head or "").strip()[:200]
    outcome = str(meta.get("outcome") or "").strip()[:200]
    return {
        "course_title": f"{cn} enablement sprint",
        "course_description": outcome or hint or f"Practice track tailored for {cn}.",
        "modules": [
            {
                "title": "Company Information: Overview",
                "description": (
                    f"Who {cn} is, what you sell, how you communicate, and how to represent "
                    "the brand on calls — grounded in your Company Information and web sources."
                ),
            },
            {
                "title": f"{cn}: live scenarios",
                "description": "Voice drills grounded in your material.",
            },
        ],
    }


def _merge_skeleton_with_lessons(
    course_title: str,
    course_description: str,
    skeleton: List[Dict[str, Any]],
    lesson_payload: Dict[str, Any],
) -> Dict[str, Any]:
    """Align lesson arrays from phase-2 JSON to skeleton modules by index."""
    mods_out: List[Dict[str, Any]] = []
    lp_mods = lesson_payload.get("modules") if isinstance(lesson_payload, dict) else None
    if not isinstance(lp_mods, list):
        lp_mods = []
    for i, sk in enumerate(skeleton):
        row: Dict[str, Any] = {"title": sk["title"], "description": sk.get("description") or ""}
        if i < len(lp_mods) and isinstance(lp_mods[i], dict):
            lr = lp_mods[i].get("lessons")
            if isinstance(lr, list) and lr:
                row["lessons"] = lr
        mods_out.append(row)
    return {
        "course_title": course_title,
        "course_description": course_description,
        "modules": mods_out,
    }


async def _llm_course_one_shot(
    dna_block: str,
    bundle: str,
    meta: Dict[str, Any],
    wizard_brief: str,
    *,
    scope_block: str = "",
) -> Dict[str, Any]:
    """Full outline in one call (latency path). Same descriptive prompt contract as two-phase."""
    module_rule = "3 to 6 MODULES"
    if meta.get("num_modules"):
        module_rule = f"EXACTLY {meta['num_modules']} MODULES"
    lesson_rule = "3 to 5 LESSON TOPICS (learning content only)"
    if meta.get("lessons_per_module"):
        lesson_rule = f"EXACTLY {meta['lessons_per_module']} LESSON TOPICS per module"
    scope = (scope_block or "").strip()
    system = render_prompt(
        "hatch/generation/library_outline_one_shot.j2",
        {
            "module_rule": module_rule,
            "lesson_rule": lesson_rule,
            "scope_block": scope or "(no ADMIN SCOPE block — use default module/lesson ranges)",
        },
    )
    wb = (wizard_brief or "").strip()
    user_prompt = f"""{_DNA_PRIMARY}

COMPANY INFORMATION (primary):
{dna_block[:8000]}

Designer metadata (JSON):
{json.dumps(meta, ensure_ascii=False)[:1200]}

WIZARD SUMMARY (goal, outcomes, topics, format — multipliers only):
{wb[:6000] if wb else "(none)"}

SOURCE MATERIAL (uploads / pasted notes — secondary to Company Information):
{bundle[:22000] if (bundle or "").strip() else "(none)"}

Design the full course outline JSON now."""
    parsed = await openai_chat_json(
        system,
        user_prompt,
        temperature=_OUTLINE_ONE_SHOT_TEMP,
        timeout=60.0,
    )
    if not isinstance(parsed, dict):
        raise ValueError("Model returned non-object JSON")
    return parsed


async def _llm_course_skeleton(
    dna_block: str,
    bundle: str,
    meta: Dict[str, Any],
    wizard_brief: str,
    *,
    scope_block: str = "",
) -> Dict[str, Any]:
    module_rule = "3 to 12 modules when the admin brief requests more (prefer 4–6 when unspecified)"
    if meta.get("num_modules"):
        module_rule = f"EXACTLY {meta['num_modules']} modules"
    scope = (scope_block or "").strip()
    system = render_prompt(
        "hatch/generation/library_outline_skeleton.j2",
        {
            "module_rule": module_rule,
            "scope_block": scope or "(no ADMIN SCOPE block — use default module ranges)",
        },
    )
    wb = (wizard_brief or "").strip()
    user_prompt = f"""{_DNA_PRIMARY}

COMPANY INFORMATION (primary):
{dna_block[:9000]}

Designer metadata (JSON):
{json.dumps(meta, ensure_ascii=False)[:1200]}

WIZARD SUMMARY (multipliers only):
{wb[:8000] if wb else "(none)"}

SOURCE MATERIAL (secondary):
{bundle[:38000] if (bundle or "").strip() else "(none)"}

Return the module spine JSON now (no lessons)."""
    parsed = await openai_chat_json(
        system,
        user_prompt,
        temperature=_OUTLINE_SKELETON_TEMP,
        timeout=48.0,
    )
    if not isinstance(parsed, dict):
        raise ValueError("Model returned non-object JSON")
    return parsed


async def _llm_fill_lessons(
    dna_block: str,
    bundle: str,
    meta: Dict[str, Any],
    wizard_brief: str,
    skeleton: List[Dict[str, Any]],
    course_title: str,
    course_description: str,
    *,
    scope_block: str = "",
) -> Dict[str, Any]:
    sk_compact = json.dumps(
        {
            "course_title": course_title,
            "course_description": course_description,
            "modules": skeleton,
        },
        ensure_ascii=False,
    )
    lesson_rule = "3 to 5 lesson topics per module (prefer count from admin brief when given)"
    if meta.get("lessons_per_module"):
        lesson_rule = f"EXACTLY {meta['lessons_per_module']} lesson topics per module"
    scope = (scope_block or "").strip()
    system = render_prompt(
        "hatch/generation/library_outline_fill_lessons.j2",
        {
            "lesson_rule": lesson_rule,
            "scope_block": scope or "(no ADMIN SCOPE block — use default lesson ranges)",
        },
    )
    wb = (wizard_brief or "").strip()
    user_prompt = f"""{_DNA_PRIMARY}

COMPANY INFORMATION (primary):
{dna_block[:6000]}

Designer metadata: {json.dumps(meta, ensure_ascii=False)[:900]}

WIZARD SUMMARY (multipliers only):
{wb[:6000] if wb else "(none)"}

SOURCE MATERIAL (secondary):
{bundle[:14000] if (bundle or "").strip() else "(none)"}

MODULE SKELETON — preserve titles and count; add lessons only:
{sk_compact[:9000]}

Return the modules JSON with lessons filled."""
    parsed = await openai_chat_json(
        system,
        user_prompt,
        temperature=_OUTLINE_FILL_TEMP,
        timeout=55.0,
    )
    if not isinstance(parsed, dict):
        raise ValueError("Model returned non-object JSON")
    return parsed


_AUDIENCE_TYPE_HINTS: Dict[str, str] = {
    "new_hire": (
        "The learner is a BRAND NEW HIRE who is new to both the company AND the role. "
        "The course MUST include: (1) company overview & culture, (2) how we sell / our sales methodology, "
        "(3) product & offer deep-dive, (4) ICP and who we sell to, (5) common objections with responses, "
        "(6) team norms and communication style. "
        "Assume zero prior knowledge of this company. Keep language welcoming and foundational."
    ),
    "experienced_new_hire": (
        "The learner is an EXPERIENCED SALES REP who is new to THIS company but already knows the role. "
        "SKIP generic sales basics. Focus on: (1) what makes this company different, "
        "(2) our specific product, pricing, and ICP, (3) our objection-handling playbook, "
        "(4) how our team operates and communicates, (5) competitive landscape and our differentiators. "
        "Assume strong sales fundamentals — go straight to company-specific content."
    ),
    "existing_employee": (
        "The learner is an EXISTING EMPLOYEE already familiar with the company culture, team, and core process. "
        "DO NOT repeat onboarding basics they already know. Focus on: "
        "(1) new skills, product updates, or territory/role changes, "
        "(2) advanced techniques and closing strategies, "
        "(3) refreshing knowledge in specific gap areas identified. "
        "Assume they know how the team works — target growth and upskilling only."
    ),
}

_TEAM_HINTS: Dict[str, str] = {
    "sales": "Tailor all scenarios, language, and examples to a SALES TEAM context (pipeline, deals, quotas, prospects).",
    "tech": "Tailor all scenarios, language, and examples to a TECHNICAL / SOLUTIONS ENGINEERING team (demos, technical discovery, integrations).",
    "customer_success": "Tailor all scenarios to CUSTOMER SUCCESS (onboarding, renewals, expansion, churn risk).",
    "marketing": "Tailor all scenarios to a MARKETING / DEMAND GEN team (messaging, positioning, campaigns, content).",
}


# When the admin named the course subject, audience only sets depth and tone.
_AUDIENCE_TONE_HINTS: Dict[str, str] = {
    "new_hire": (
        "Learners are BRAND NEW HIRES: assume zero prior knowledge of this company; "
        "keep language welcoming and foundational."
    ),
    "experienced_new_hire": (
        "Learners are EXPERIENCED professionals new to THIS company: skip generic basics, "
        "focus on how this company does it."
    ),
    "existing_employee": (
        "Learners are EXISTING EMPLOYEES: skip onboarding basics, target growth and gaps."
    ),
}


def _subject_prompt_block(course_title: str, goal: str, expectations: str) -> str:
    """Admin-set course subject; overrides the default sales-ramp structure."""
    title = (course_title or "").strip()[:200]
    if not title:
        return ""
    lines = [
        "COURSE SUBJECT (set by the admin, binding; overrides the default sales ramp structure):",
        f"- Title: {title}",
    ]
    g = (goal or "").strip()
    if g and g != title:
        lines.append(f"- Goal: {g[:600]}")
    e = (expectations or "").strip()
    if e and e != g:
        lines.append(f"- Expected outcomes: {e[:800]}")
    lines.extend(
        [
            "- Every module and lesson must teach THIS subject. Do not add modules on other "
            "topics (product, ICP, pricing, sales methodology, objection handling, company "
            "overview) unless the title or goal asks for them.",
            "- Use Company Information and source material for facts about this subject at this "
            "company (values, policies, culture, processes, real examples). If they say little "
            "about it, teach the subject itself at the right depth without inventing company "
            "specifics.",
            '- The "Company Information: Overview" first module rule applies only when the '
            "subject is company onboarding.",
            f'- Set "course_title" to exactly: {title}',
        ]
    )
    return "\n".join(lines)


def _audience_guidance_block(audience_type: str, team: str, *, subject_locked: bool = False) -> str:
    lines: List[str] = []
    hints = _AUDIENCE_TONE_HINTS if subject_locked else _AUDIENCE_TYPE_HINTS
    hint = hints.get(audience_type.lower().strip(), "")
    if hint:
        lines.append(f"AUDIENCE TYPE: {hint}")
    team_hint = _TEAM_HINTS.get(team.lower().strip().replace(" ", "_").replace("-", "_"), "")
    if team_hint:
        lines.append(f"TEAM CONTEXT: {team_hint}")
    if lines:
        return "\n".join(lines)
    return ""


async def generate_library_course_outline(
    wire: CompanyDnaWire,
    *,
    pasted_text: str,
    wizard_brief: str = "",
    file_name: str | None,
    file_bytes: bytes | None,
    file_content_type: str | None,
    extract_goals: List[str],
    audience: List[str],
    outcome: str,
    format_pref: str,
    difficulty: str = "standard",
    audience_type: str = "",
    team: str = "",
    num_modules: Optional[int] = None,
    lessons_per_module: Optional[int] = None,
    duration_per_lesson: Optional[int] = None,
    rag_session_id: str | None = None,
    course_title: str = "",
    expectations: str = "",
) -> LibraryCourseGenResponse:
    outline = await _generate_library_course_outline(
        wire,
        pasted_text=pasted_text,
        wizard_brief=wizard_brief,
        file_name=file_name,
        file_bytes=file_bytes,
        file_content_type=file_content_type,
        extract_goals=extract_goals,
        audience=audience,
        outcome=outcome,
        format_pref=format_pref,
        difficulty=difficulty,
        audience_type=audience_type,
        team=team,
        num_modules=num_modules,
        lessons_per_module=lessons_per_module,
        duration_per_lesson=duration_per_lesson,
        rag_session_id=rag_session_id,
        course_title=course_title,
        expectations=expectations,
    )
    title = (course_title or "").strip()[:200]
    if title:
        outline = outline.model_copy(update={"course_title": title})
    return outline


async def _generate_library_course_outline(
    wire: CompanyDnaWire,
    *,
    pasted_text: str,
    wizard_brief: str,
    file_name: str | None,
    file_bytes: bytes | None,
    file_content_type: str | None,
    extract_goals: List[str],
    audience: List[str],
    outcome: str,
    format_pref: str,
    difficulty: str,
    audience_type: str,
    team: str,
    num_modules: Optional[int],
    lessons_per_module: Optional[int],
    duration_per_lesson: Optional[int],
    rag_session_id: str | None,
    course_title: str,
    expectations: str,
) -> LibraryCourseGenResponse:
    user_parts: List[str] = []
    pt = (pasted_text or "").strip()
    if pt:
        user_parts.append("--- USER PASTED TEXT ---\n" + pt[:24000])
    if file_bytes and file_name:
        extracted = (
            extract_text(file_name, file_bytes, file_content_type or "application/octet-stream")
            or ""
        )
        extracted = extracted.strip()
        if extracted:
            user_parts.append(f"--- USER FILE ({file_name}) ---\n{extracted[:24000]}")
    bundle = "\n\n".join(user_parts).strip()
    wb = (wizard_brief or "").strip()
    scope_nm, scope_lpm, scope_dpl = _resolve_scope(
        wb, num_modules, lessons_per_module, duration_per_lesson
    )
    depth = normalize_course_difficulty(difficulty)
    subject_block = _subject_prompt_block(course_title, outcome, expectations)
    scope_block = "\n".join(
        part
        for part in (
            subject_block,
            _DNA_PRIMARY,
            _difficulty_prompt_block(depth),
            _scope_prompt_block(scope_nm, scope_lpm, scope_dpl),
            _format_pref_prompt_block(format_pref),
        )
        if part
    )
    coerce_kw = {
        "max_modules": scope_nm or _MAX_MODULES,
        "default_lessons": scope_lpm or 3,
        "default_duration": scope_dpl or 8,
    }
    meta = {
        "extract_goals": extract_goals[:12],
        "audience": audience[:4],
        "outcome": (outcome or "").strip()[:600],
        "format_pref": (format_pref or "mixed").strip()[:40],
        "difficulty": depth,
    }
    if scope_nm is not None:
        meta["num_modules"] = scope_nm
    if scope_lpm is not None:
        meta["lessons_per_module"] = scope_lpm
    if scope_dpl is not None:
        meta["duration_per_lesson"] = scope_dpl
    meta_blob = json.dumps(meta, ensure_ascii=False)
    dna_block = _dna_context_block(wire)
    audience_block = _audience_guidance_block(
        audience_type, team, subject_locked=bool(subject_block)
    )
    if audience_block:
        dna_block = audience_block + "\n\n" + dna_block
    if audience_type:
        meta["audience_type"] = audience_type.strip()[:32]
    if team:
        meta["team"] = team.strip()[:32]

    rag_query = " ".join(
        part
        for part in (
            (course_title or "").strip(),
            (outcome or "").strip(),
            (wizard_brief or "").strip()[:800],
            wire.company_name or "",
            wire.product_description or "",
        )
        if part
    )
    rag_block = await fetch_rag_context_for_course(rag_session_id, query=rag_query)
    if rag_block:
        bundle = (bundle + "\n\n" + rag_block).strip() if bundle else rag_block

    context_size = len(bundle) + len(wb) + min(len(meta_blob), 400)
    dna_rich = len(dna_block.strip()) >= 350
    if context_size < 100 and not dna_rich:
        raise ValueError(
            "Add a bit more context — paste notes, pick goals, complete Company Information, "
            "or include a short summary (about 100+ characters combined)."
        )

    try:
        fast = await _llm_course_one_shot(dna_block, bundle, meta, wb, scope_block=scope_block)
        outline = _coerce_response(fast, **coerce_kw)
        return _enforce_scope(
            outline,
            num_modules=scope_nm,
            lessons_per_module=scope_lpm,
            duration_per_lesson=scope_dpl,
        )
    except Exception as e:
        logger.warning("library course one-shot failed, using two-phase fallback: %s", e)

    sk_titles: tuple[str, str, List[Dict[str, Any]]]
    try:
        p1 = await _llm_course_skeleton(dna_block, bundle, meta, wb, scope_block=scope_block)
        sk_titles = _coerce_skeleton(p1, max_modules=scope_nm or _MAX_MODULES)
    except Exception as e:
        logger.warning("library course skeleton LLM failed: %s", e)
        sk_titles = _coerce_skeleton(_default_skeleton(wire, meta, bundle[:500]))

    ct, cd, skeleton = sk_titles
    if len(skeleton) < 2 and scope_nm is None:
        sk_titles = _coerce_skeleton(_default_skeleton(wire, meta, bundle[:500]))
        ct, cd, skeleton = sk_titles

    base_title = (ct or "").strip() or "Generated course"
    merged: Dict[str, Any]
    try:
        p2 = await _llm_fill_lessons(
            dna_block,
            bundle,
            meta,
            wb,
            skeleton,
            base_title,
            cd,
            scope_block=scope_block,
        )
        merged = _merge_skeleton_with_lessons(base_title, cd, skeleton, p2)
    except Exception as e:
        logger.warning("library course lessons LLM failed, using default lessons: %s", e)
        merged = {
            "course_title": base_title,
            "course_description": cd,
            "modules": [{**m, "lessons": []} for m in skeleton],
        }

    outline = _coerce_response(merged, **coerce_kw)
    return _enforce_scope(
        outline,
        num_modules=scope_nm,
        lessons_per_module=scope_lpm,
        duration_per_lesson=scope_dpl,
    )
