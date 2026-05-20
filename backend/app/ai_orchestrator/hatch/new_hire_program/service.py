"""
Ensure every org has a DNA-backed new-hire course (Sales Ramp) and keep Module 1 in sync.
"""

from __future__ import annotations

import hashlib
import logging
from typing import Any, Dict, Optional
from uuid import UUID

from app.database import get_db_session
from app.features.company_dna.company_overview_module import is_company_overview_module
from app.features.company_dna.role_impact_module import is_role_impact_module
from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.features.hatch_courses.new_hire_course import (
    NEW_HIRE_COURSE_META,
    NEW_HIRE_MODULE_SPECS,
    default_content_types_for_title,
    new_hire_static_course_template,
)
from app.features.hatch_courses.service import HatchCourseService
from app.models.hatch_config import HatchConfig
from app.models.hatch_courses import HatchCourse
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)

PROGRAM_TITLE_SUFFIX = "Sales Ramp"


def dna_content_fingerprint(organization_id: UUID) -> str:
    ctx = build_full_generation_context(organization_id)
    return hashlib.sha256(ctx.encode("utf-8")).hexdigest()[:16]


def _course_title_from_dna(organization_id: UUID) -> str:
    ctx = build_full_generation_context(organization_id)
    name = "Your team"
    for line in ctx.splitlines():
        if line.startswith("COMPANY:"):
            name = line.replace("COMPANY:", "").strip() or name
            break
    return f"{name} {PROGRAM_TITLE_SUFFIX}"


def _role_module_needs_regen(db, module_id: UUID) -> bool:
    """True when Module 2 is empty or still on the legacy generic read/read flow."""
    from app.models.hatch_module_content_blocks import HatchModuleContentBlock

    expected = default_content_types_for_title("Your Role and Impact") or []
    rows = (
        db.query(HatchModuleContentBlock)
        .filter(HatchModuleContentBlock.module_id == module_id)
        .all()
    )
    if len(rows) < max(6, len(expected) - 4):
        return True
    have = {r.block_type for r in rows}
    role_reads = {t for t in expected if t.startswith("read_role_")}
    if role_reads and not role_reads.issubset(have):
        return True
    if have == {"intro", "read", "quiz", "module_assessment", "module_assessment_report", "complete"}:
        return True
    return False


def _find_new_hire_course(db, organization_id: UUID) -> Optional[HatchCourse]:
    return (
        db.query(HatchCourse)
        .filter(
            HatchCourse.organization_id == organization_id,
            HatchCourse.library_audience == "new_hire",
        )
        .order_by(HatchCourse.updated_at.desc())
        .first()
    )


async def _build_full_scaffolding(organization_id: UUID) -> Dict[str, Any]:
    from app.features.hatch_courses.ai_flow_planner import plan_block_flows

    static = new_hire_static_course_template()
    try:
        planned = await plan_block_flows(
            organization_id,
            course_title=_course_title_from_dna(organization_id),
            course_description=NEW_HIRE_COURSE_META["description"],
            course_profile="new_hire",
        )
        return planned
    except Exception as e:
        logger.warning("plan_block_flows failed, using static template: %s", e)
        static["title"] = _course_title_from_dna(organization_id)
        return static


async def ensure_new_hire_program(
    organization_id: UUID,
    user_id: UUID,
    *,
    regenerate_module_one: bool = True,
    regenerate_module_two: bool = False,
) -> Dict[str, Any]:
    """
    Create or refresh the org new-hire course (13 modules). By default regenerates
    Company DNA (module 1) and Your Role and Impact (module 2) from current DNA.
    """
    course_service = HatchCourseService()
    fingerprint = dna_content_fingerprint(organization_id)

    with get_db_session() as db:
        existing = _find_new_hire_course(db, organization_id)
        existing_course_id: Optional[UUID] = existing.id if existing else None

    if existing_course_id:
        course_id = existing_course_id
        course_service.update_course(
            course_id,
            organization_id,
            {
                "title": _course_title_from_dna(organization_id),
                "library_audience": "new_hire",
            },
        )
    else:
        created = course_service.create_course(
            organization_id,
            user_id,
            title=_course_title_from_dna(organization_id),
            description=NEW_HIRE_COURSE_META["description"],
            library_audience="new_hire",
        )
        course_id = UUID(str(created["id"]))

    with get_db_session() as db:
        module_count = (
            db.query(HatchModule).filter(HatchModule.course_id == course_id).count()
        )

    if module_count != len(NEW_HIRE_MODULE_SPECS):
        scaffolding = await _build_full_scaffolding(organization_id)
        course_service.create_modules_from_scaffolding(course_id, organization_id, scaffolding)

    company_dna_module_id: Optional[UUID] = None
    role_impact_module_id: Optional[UUID] = None
    with get_db_session() as db:
        mods = (
            db.query(HatchModule)
            .filter(HatchModule.course_id == course_id)
            .order_by(HatchModule.order_index)
            .all()
        )
        for m in mods:
            if is_company_overview_module(m.title or ""):
                company_dna_module_id = m.id
            if is_role_impact_module(m.title or ""):
                role_impact_module_id = m.id

        course_row = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
        if course_row:
            course_row.is_active = True
        cfg = db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        if cfg:
            progress = dict(cfg.setup_checklist_progress or {})
            progress["new_hire_program"] = {
                "course_id": str(course_id),
                "dna_content_fingerprint": fingerprint,
            }
            cfg.setup_checklist_progress = progress
            cfg.curriculum_generated = True
        db.flush()

    if regenerate_module_one and company_dna_module_id:
        await regenerate_company_dna_module(organization_id, company_dna_module_id)

    if role_impact_module_id:
        with get_db_session() as db:
            needs_m2 = _role_module_needs_regen(db, role_impact_module_id)
        if regenerate_module_two or needs_m2:
            await regenerate_role_impact_module(organization_id, role_impact_module_id)

    refreshed = course_service.get_course(course_id)
    return {
        "course_id": str(course_id),
        "course": refreshed,
        "company_dna_module_id": str(company_dna_module_id) if company_dna_module_id else None,
        "role_impact_module_id": str(role_impact_module_id) if role_impact_module_id else None,
        "dna_fingerprint": fingerprint,
        "module_count": len(refreshed.get("modules") or []) if refreshed else 0,
    }


async def regenerate_company_dna_module(organization_id: UUID, module_id: UUID) -> Dict[str, Any]:
    """Regenerate all content blocks for the Company DNA module from current DNA."""
    from app.ai_orchestrator.hatch.company_dna import clear_company_dna_bundle_cache
    from app.features.hatch_courses.ai_content_generator import ContentGenerator

    clear_company_dna_bundle_cache(organization_id)

    with get_db_session() as db:
        mod = db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if not mod:
            raise ValueError("Module not found")
        course_id: UUID = mod.course_id
        meta = dict(mod.module_metadata or {}) if isinstance(mod.module_metadata, dict) else {}
        meta["dna_stale"] = False
        meta["company_dna_module"] = True
        meta["end_of_module_practice"] = {"enabled": False}
        meta["dna_context_at"] = dna_content_fingerprint(organization_id)
        mod.module_metadata = meta
        db.flush()

    generator = ContentGenerator(course_id, organization_id)
    result = await generator.generate_content(module_id=module_id)
    return result


async def regenerate_role_impact_module(organization_id: UUID, module_id: UUID) -> Dict[str, Any]:
    """Regenerate Module 2 — Your Role and Impact from DNA + role pedagogy bundle."""
    from app.ai_orchestrator.hatch.role_impact import clear_role_impact_bundle_cache
    from app.features.hatch_courses.ai_content_generator import ContentGenerator

    clear_role_impact_bundle_cache(organization_id)

    flow = default_content_types_for_title("Your Role and Impact") or []
    spec = next((s for s in NEW_HIRE_MODULE_SPECS if s["order_index"] == 2), None)

    with get_db_session() as db:
        mod = db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if not mod:
            raise ValueError("Module not found")
        course_id: UUID = mod.course_id
        if flow:
            mod.block_flow = flow
        if spec and spec.get("description"):
            mod.description = spec["description"]
        meta = dict(mod.module_metadata or {}) if isinstance(mod.module_metadata, dict) else {}
        meta["dna_stale"] = False
        meta["role_impact_module"] = True
        meta["dna_context_at"] = dna_content_fingerprint(organization_id)
        mod.module_metadata = meta
        db.flush()

    generator = ContentGenerator(course_id, organization_id)
    return await generator.generate_content(module_id=module_id)


async def sync_program_on_dna_change(organization_id: UUID, user_id: UUID) -> Dict[str, Any]:
    """Called after Company DNA save — refresh module 1 if DNA fingerprint changed."""
    from app.features.company_dna.crm_refresh import mark_draft_modules_dna_stale

    new_fp = dna_content_fingerprint(organization_id)
    mark_draft_modules_dna_stale(organization_id)

    with get_db_session() as db:
        cfg = db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        old_fp = None
        if cfg and isinstance(cfg.setup_checklist_progress, dict):
            prog = cfg.setup_checklist_progress.get("new_hire_program") or {}
            if isinstance(prog, dict):
                old_fp = prog.get("dna_content_fingerprint")

    needs_regen = old_fp != new_fp
    result = await ensure_new_hire_program(
        organization_id,
        user_id,
        regenerate_module_one=needs_regen,
        regenerate_module_two=needs_regen,
    )
    result["dna_changed"] = needs_regen
    return result
