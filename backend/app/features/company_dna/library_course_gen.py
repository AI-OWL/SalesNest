"""LLM outline for SalesNest library: multi-module course from user content + Company DNA context.

Uses a two-call pattern: (1) compact skeleton of modules, (2) lesson lists only — smaller JSON per step.
"""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, List

from app.features.company_dna.crm_intelligence import format_wire_crm_supplement
from app.features.company_dna.schemas import (
    CompanyDnaWire,
    LibraryCourseGenResponse,
    LibraryCourseLessonOutline,
    LibraryCourseModuleOutline,
)
from app.features.hatch_admin.doc_extract import extract_text
from app.features.hatch_ai.llm import openai_chat_json

logger = logging.getLogger(__name__)

_ALLOWED_LESSON_TYPES = frozenset({"voice_drill", "ai_scored", "reading"})


def _clip(s: str | None, n: int) -> str:
    t = (s or "").strip()
    if len(t) <= n:
        return t
    return t[: n - 1] + "…"


def _dna_context_block(wire: CompanyDnaWire) -> str:
    icp = wire.icp
    objections = wire.objections or []
    obj_bits = []
    for o in objections[:5]:
        t = str(o.text or "").strip()
        if t:
            obj_bits.append(t[:320])
    vps = " | ".join((wire.value_propositions or [])[:6])[:1200]
    comp_bits = []
    for c in (wire.competitors or [])[:5]:
        n = str(getattr(c, "name", "") or "").strip()
        if n:
            comp_bits.append(n[:120])

    parts = [
        f"Company: {wire.company_name}",
        f"Industry: {_clip(wire.industry, 200)}",
        f"Product / offer: {_clip(wire.product_description, 1800)}",
        f"Value props: {_clip(vps, 1200)}",
        f"ICP summary: {_clip(icp.description if hasattr(icp, 'description') else str(icp), 900)}",
        f"Buyer role: {_clip(icp.buyer_role if hasattr(icp, 'buyer_role') else '', 200)}",
        f"Objections we know: {'; '.join(obj_bits) if obj_bits else '(none yet)'}",
        f"Competitors: {'; '.join(comp_bits) if comp_bits else '(none yet)'}",
        f"Pricing notes: {_clip(wire.pricing_context, 600)}",
        f"DNA overall health %: {getattr(wire.health_scores, 'overall', 0) if wire.health_scores else 0}",
    ]
    crm_extra = format_wire_crm_supplement(
        deal_size_avg=wire.deal_size_avg,
        sales_cycle_days=wire.sales_cycle_days,
        winning_patterns=wire.winning_patterns,
    )
    if crm_extra:
        parts.append(crm_extra)
    return "\n".join(parts)


def _normalize_lesson(raw: Dict[str, Any], idx: int) -> LibraryCourseLessonOutline:
    title = str(raw.get("title") or f"Lesson {idx + 1}").strip()[:200]
    t = str(raw.get("type") or "voice_drill").strip()
    if t not in _ALLOWED_LESSON_TYPES:
        t = "voice_drill"
    try:
        dur = int(raw.get("duration_minutes") or 8)
    except (TypeError, ValueError):
        dur = 8
    dur = max(3, min(45, dur))
    try:
        order = int(raw.get("order") or idx)
    except (TypeError, ValueError):
        order = idx
    return LibraryCourseLessonOutline(title=title, type=t, duration_minutes=dur, order=order)


def _normalize_module(raw: Dict[str, Any], idx: int) -> LibraryCourseModuleOutline | None:
    title = str(raw.get("title") or "").strip()
    if not title:
        return None
    desc = str(raw.get("description") or "").strip()[:2000]
    lessons_raw = raw.get("lessons") or []
    if not isinstance(lessons_raw, list):
        lessons_raw = []
    lessons: List[LibraryCourseLessonOutline] = []
    for i, lr in enumerate(lessons_raw[:6]):
        if isinstance(lr, dict):
            lessons.append(_normalize_lesson(lr, i))
    if not lessons:
        lessons = [
            LibraryCourseLessonOutline(
                title="Warm-up practice", type="voice_drill", duration_minutes=8, order=0
            ),
            LibraryCourseLessonOutline(
                title="Applied scenario", type="ai_scored", duration_minutes=12, order=1
            ),
            LibraryCourseLessonOutline(
                title="Read & reflect", type="reading", duration_minutes=6, order=2
            ),
        ]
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


def _coerce_response(parsed: Dict[str, Any]) -> LibraryCourseGenResponse:
    ct = str(parsed.get("course_title") or parsed.get("title") or "Generated course").strip()[:240]
    cd = str(parsed.get("course_description") or parsed.get("description") or "").strip()[:2000]
    mods_raw = parsed.get("modules") or []
    if not isinstance(mods_raw, list):
        mods_raw = []
    modules: List[LibraryCourseModuleOutline] = []
    for i, m in enumerate(mods_raw[:8]):
        if isinstance(m, dict):
            nm = _normalize_module(m, i)
            if nm:
                modules.append(nm)
    modules = _ensure_min_modules(ct, modules)
    return LibraryCourseGenResponse(course_title=ct, course_description=cd, modules=modules)


def _coerce_skeleton(parsed: Any) -> tuple[str, str, List[Dict[str, Any]]]:
    if not isinstance(parsed, dict):
        return "", "", []
    ct = str(parsed.get("course_title") or parsed.get("title") or "").strip()[:240]
    cd = str(parsed.get("course_description") or parsed.get("description") or "").strip()[:2000]
    mods_raw = parsed.get("modules") or []
    if not isinstance(mods_raw, list):
        mods_raw = []
    skeleton: List[Dict[str, Any]] = []
    for m in mods_raw[:8]:
        if not isinstance(m, dict):
            continue
        title = str(m.get("title") or "").strip()
        if not title:
            continue
        skeleton.append(
            {"title": title[:200], "description": str(m.get("description") or "").strip()[:2000]}
        )
    return ct, cd, skeleton


def _default_skeleton(wire: CompanyDnaWire, meta: Dict[str, Any], head: str) -> Dict[str, Any]:
    cn = (wire.company_name or "Team").strip()[:60] or "Team"
    hint = (head or "").strip()[:200]
    outcome = str(meta.get("outcome") or "").strip()[:200]
    return {
        "course_title": f"{cn} enablement sprint",
        "course_description": outcome or hint or f"Practice track tailored for {cn}.",
        "modules": [
            {"title": f"{cn}: foundations", "description": "Baseline discovery and talk tracks."},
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
) -> Dict[str, Any]:
    """Single compact LLM call — faster than skeleton + fill for typical outlines."""
    system = """You are a sales enablement curriculum designer. Return ONLY valid JSON (no markdown).
Design a training COURSE with 3 or 4 MODULES. Each module has exactly 2 lessons (keep JSON small)."""
    wb = (wizard_brief or "").strip()
    extra = f"\n--- WIZARD SUMMARY ---\n{wb[:6000]}\n" if wb else ""
    user_prompt = f"""Company / DNA (may be partial):
{dna_block[:3500]}

Designer metadata: {json.dumps(meta)[:800]}
{extra}
Source material:
{bundle[:22000]}

Return JSON:
{{
  "course_title": "string",
  "course_description": "string",
  "modules": [
    {{
      "title": "string",
      "description": "string",
      "lessons": [
        {{"title": "string", "type": "voice_drill|ai_scored|reading", "duration_minutes": 8, "order": 0}},
        {{"title": "string", "type": "voice_drill|ai_scored|reading", "duration_minutes": 10, "order": 1}}
      ]
    }}
  ]
}}

Rules:
- 3 or 4 modules (prefer 3 unless material clearly needs 4).
- Each module: exactly 2 lessons; use only voice_drill, ai_scored, reading; vary types across the course.
- 5–20 minutes per lesson.
- Titles specific to the company/material."""
    parsed = await openai_chat_json(system, user_prompt, temperature=0.28, timeout=52.0)
    if not isinstance(parsed, dict):
        raise ValueError("Model returned non-object JSON")
    return parsed


async def _llm_course_skeleton(
    dna_block: str,
    bundle: str,
    meta: Dict[str, Any],
    wizard_brief: str,
) -> Dict[str, Any]:
    system = """You are a sales enablement curriculum designer. Return ONLY valid JSON (no markdown).
Design a cohesive training COURSE outline: titles and module blurbs only — no lessons yet."""
    wb = (wizard_brief or "").strip()
    extra = f"\n--- HATCH / UPLOAD WIZARD SUMMARY ---\n{wb[:8000]}\n" if wb else ""
    user_prompt = f"""Company / DNA context (may be partial):
{dna_block}

Designer metadata (JSON): {json.dumps(meta)}

Learner-facing source material:
{bundle[:38000]}
{extra}

Return JSON:
{{
  "course_title": "string",
  "course_description": "string",
  "modules": [
    {{"title": "string", "description": "string"}}
  ]
}}

Rules:
- 3 to 6 modules (prefer 4 when material is rich).
- Titles must be specific to the company/material (not generic placeholders).
- Descriptions: one sentence each on what reps practice."""

    parsed = await openai_chat_json(system, user_prompt, temperature=0.35, timeout=42.0)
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
) -> Dict[str, Any]:
    system = """You are a sales enablement curriculum designer. Return ONLY valid JSON (no markdown).
Add lesson rows to each module; keep module order and titles exactly as given."""
    sk_compact = json.dumps(
        {
            "course_title": course_title,
            "course_description": course_description,
            "modules": skeleton,
        },
        ensure_ascii=False,
    )
    wb = (wizard_brief or "").strip()
    coach = f"\n--- HATCH / WIZARD SUMMARY ---\n{wb[:6000]}\n" if wb else ""
    user_prompt = f"""Company / DNA (truncated):
{dna_block[:4000]}

Designer metadata: {json.dumps(meta)[:900]}
{coach}
Source excerpt:
{bundle[:14000]}

MODULE SKELETON — preserve titles and count; add lessons only:
{sk_compact[:9000]}

Return JSON with the SAME modules array length and same each "title", each object including "lessons":
{{
  "modules": [
    {{
      "title": "(same as input)",
      "description": "(same as input)",
      "lessons": [
        {{"title": "string", "type": "voice_drill|ai_scored|reading", "duration_minutes": 8, "order": 0}}
      ]
    }}
  ]
}}

Rules:
- 2 to 4 lessons per module; mix at least two lesson types across the course.
- Durations 3–30 minutes; orders 0..n-1."""

    parsed = await openai_chat_json(system, user_prompt, temperature=0.3, timeout=48.0)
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


def _audience_guidance_block(audience_type: str, team: str) -> str:
    lines: List[str] = []
    hint = _AUDIENCE_TYPE_HINTS.get(audience_type.lower().strip(), "")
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
    audience_type: str = "",
    team: str = "",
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
    meta = {
        "extract_goals": extract_goals[:12],
        "audience": audience[:4],
        "outcome": (outcome or "").strip()[:600],
        "format_pref": (format_pref or "mixed").strip()[:40],
    }
    meta_blob = json.dumps(meta, ensure_ascii=False)
    if len(bundle) + len(wb) + min(len(meta_blob), 400) < 100:
        raise ValueError(
            "Add a bit more context — paste notes, pick goals, or include a short summary (about 100+ characters combined)."
        )

    dna_block = _dna_context_block(wire)
    audience_block = _audience_guidance_block(audience_type, team)
    if audience_block:
        dna_block = audience_block + "\n\n" + dna_block
    if audience_type:
        meta["audience_type"] = audience_type.strip()[:32]
    if team:
        meta["team"] = team.strip()[:32]

    try:
        fast = await _llm_course_one_shot(dna_block, bundle, meta, wb)
        return _coerce_response(fast)
    except Exception as e:
        logger.warning("library course one-shot failed, using two-phase fallback: %s", e)

    sk_titles: tuple[str, str, List[Dict[str, Any]]]
    try:
        p1 = await _llm_course_skeleton(dna_block, bundle, meta, wb)
        sk_titles = _coerce_skeleton(p1)
    except Exception as e:
        logger.warning("library course skeleton LLM failed: %s", e)
        sk_titles = _coerce_skeleton(_default_skeleton(wire, meta, bundle[:500]))

    ct, cd, skeleton = sk_titles
    if len(skeleton) < 2:
        sk_titles = _coerce_skeleton(_default_skeleton(wire, meta, bundle[:500]))
        ct, cd, skeleton = sk_titles

    base_title = (ct or "").strip() or "Generated course"
    merged: Dict[str, Any]
    try:
        p2 = await _llm_fill_lessons(dna_block, bundle, meta, wb, skeleton, base_title, cd)
        merged = _merge_skeleton_with_lessons(base_title, cd, skeleton, p2)
    except Exception as e:
        logger.warning("library course lessons LLM failed, using default lessons: %s", e)
        merged = {
            "course_title": base_title,
            "course_description": cd,
            "modules": [{**m, "lessons": []} for m in skeleton],
        }

    return _coerce_response(merged)
