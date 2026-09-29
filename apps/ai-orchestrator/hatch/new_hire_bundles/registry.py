"""
Registry of DNA-backed new-hire modules (1–13) and bundle resolution.
"""

from __future__ import annotations

import logging
from typing import Any, Callable, Dict, FrozenSet, Optional, Tuple
from uuid import UUID

from app.features.company_dna.company_overview_module import is_company_overview_module
from app.features.company_dna.icp_module import is_icp_module
from app.features.company_dna.pitch_module import is_pitch_module
from app.features.company_dna.role_impact_module import is_role_impact_module
from app.features.hatch_courses.new_hire_course import (
    NEW_HIRE_MODULE_SPECS,
    default_content_types_for_title,
)

from .shared import company_name, llm_json_for_module
from .templates import TEMPLATE_BY_KEY

logger = logging.getLogger(__name__)

_BUNDLE_CACHE: Dict[str, Dict[str, Any]] = {}

# Modules 5–13 slug → title match
_SLUG_BY_TITLE = {
    "discovery": "discovery",
    "presenting solutions": "solutions",
    "objection handling": "objection",
    "your close": "close",
    "leaving a voicemail": "voicemail",
    "follow-up": "followup",
    "follow up": "followup",
    "mindset and performance": "mindset",
    "advanced sales conversations": "advanced",
    "live readiness": "live",
}


def module_slug(module_title: str) -> Optional[str]:
    t = (module_title or "").strip().lower()
    for needle, slug in _SLUG_BY_TITLE.items():
        if needle in t:
            return slug
    if is_company_overview_module(module_title):
        return "company_dna"
    if is_role_impact_module(module_title):
        return "role"
    if is_icp_module(module_title):
        return "icp"
    if is_pitch_module(module_title):
        return "pitch"
    return None


def is_dna_backed_module(module_title: str) -> bool:
    return module_slug(module_title) is not None


def block_types_for_module(module_title: str) -> FrozenSet[str]:
    flow = default_content_types_for_title(module_title) or []
    return frozenset(flow)


def module_needs_regen(db, module_id: UUID, module_title: str) -> bool:
    from app.models.hatch_module_content_blocks import HatchModuleContentBlock
    from app.models.hatch_modules import HatchModule

    expected = default_content_types_for_title(module_title) or []
    mod = db.query(HatchModule).filter(HatchModule.id == module_id).first()
    if mod and mod.block_flow:
        expected = list(mod.block_flow)
    rows = (
        db.query(HatchModuleContentBlock)
        .filter(HatchModuleContentBlock.module_id == module_id)
        .all()
    )
    if not rows:
        return True
    min_blocks = len(expected) if expected else 1
    if len(rows) < min_blocks:
        return True
    if any(not (r.content if isinstance(r.content, dict) else r.content) for r in rows):
        return True
    # Empty JSON payloads still need regen.
    for r in rows:
        content = r.content if isinstance(r.content, dict) else {}
        if not content:
            return True
    have = {r.block_type for r in rows}
    custom_reads = {t for t in expected if t.startswith("read_") and t not in ("read",)}
    if custom_reads and not custom_reads.issubset(have):
        return True
    if have == {
        "intro",
        "read",
        "quiz",
        "module_assessment",
        "module_assessment_report",
        "complete",
    }:
        return True
    return False


async def _generate_bundle_slug(
    slug: str,
    organization_id: UUID,
    *,
    module_title: str = "",
) -> Dict[str, Any]:
    from app.features.company_dna.dna_generation_context import build_full_generation_context
    from app.features.hatch_courses.generation_prompts import dna_bundle_enhancement_extra

    ctx = build_full_generation_context(organization_id)
    name = company_name(ctx)
    factory = TEMPLATE_BY_KEY.get(slug)
    if not factory:
        return {}
    bundle = factory(name)
    title = module_title or slug.replace("_", " ").title()
    keys = list(bundle.keys())
    schema = (
        'Return JSON: {"lessons": {' + ", ".join(f'"{k}": {{...}}' for k in keys[:24]) + "}}}. "
        "Each lesson value must be a complete block payload (sections, cards, quiz fields, etc.) "
        f"for module «{title}». Include every key: {', '.join(keys)}. "
        "SHORT READS: each read_* lesson is ONE idea — at most 1–2 sections, "
        "each body up to one solid paragraph (about 3–5 speakable sentences); "
        "never put caption on teaching points; never emit meta notes like Focus on… as learner copy; "
        "examples lessons use at most 2 cards "
        "(one Say this / Not this contrast)."
    )
    parsed = await llm_json_for_module(
        organization_id,
        module_name=title,
        focus="full_module_lessons",
        user_schema=schema,
        system_extra=dna_bundle_enhancement_extra(title),
        timeout=180.0,
    )
    if parsed and isinstance(parsed.get("lessons"), dict):
        from hatch.module_assessment.scope_guard import (
            guard_assessment_llm_fields,
            lock_assessment_payload_to_company,
        )

        for key, val in parsed["lessons"].items():
            if key not in bundle or not isinstance(val, dict):
                continue
            if key == "module_assessment":
                base = dict(bundle[key])
                guarded = guard_assessment_llm_fields(
                    module_title or title,
                    candidate_brief=(
                        str(val["scenarioBrief"]).strip() if val.get("scenarioBrief") else None
                    ),
                    fallback_brief=str(base.get("scenarioBrief") or ""),
                    candidate_objectives=(
                        val.get("objectives") if isinstance(val.get("objectives"), list) else None
                    ),
                    fallback_objectives=list(base.get("objectives") or []),
                    candidate_questions=(
                        val.get("certificationQuestions")
                        if isinstance(val.get("certificationQuestions"), list)
                        else None
                    ),
                    fallback_questions=list(base.get("certificationQuestions") or []),
                    company_name=name,
                )
                merged = {**base, **val}
                merged["scenarioBrief"] = guarded["scenarioBrief"]
                if guarded["objectives"]:
                    merged["objectives"] = guarded["objectives"]
                if guarded["certificationQuestions"]:
                    merged["certificationQuestions"] = guarded["certificationQuestions"]
                bundle[key] = lock_assessment_payload_to_company(
                    merged, module_title or title, name
                )
            else:
                bundle[key] = {**bundle[key], **val}
    return bundle


async def generate_module_bundle(organization_id: UUID, module_title: str) -> Dict[str, Any]:
    slug = module_slug(module_title)
    if not slug:
        return {}

    if slug in ("company_dna", "role", "icp", "pitch"):
        if slug == "company_dna":
            from hatch.company_dna import generate_company_dna_bundle

            return await generate_company_dna_bundle(organization_id)
        if slug == "role":
            from hatch.role_impact import generate_role_impact_bundle

            return await generate_role_impact_bundle(organization_id)
        if slug == "icp":
            from hatch.icp_understanding import generate_icp_bundle

            return await generate_icp_bundle(organization_id)
        if slug == "pitch":
            from hatch.pitch import generate_pitch_bundle

            return await generate_pitch_bundle(organization_id)

    cache_key = f"{organization_id}:{slug}"
    if cache_key in _BUNDLE_CACHE:
        return _BUNDLE_CACHE[cache_key]

    bundle = await _generate_bundle_slug(slug, organization_id, module_title=module_title)
    _BUNDLE_CACHE[cache_key] = bundle
    return bundle


def clear_module_bundle_cache(
    organization_id: Optional[UUID] = None, module_title: Optional[str] = None
) -> None:
    if organization_id is None:
        _BUNDLE_CACHE.clear()
        from hatch.company_dna import clear_company_dna_bundle_cache
        from hatch.icp_understanding import clear_icp_bundle_cache
        from hatch.pitch import clear_pitch_bundle_cache
        from hatch.role_impact import clear_role_impact_bundle_cache

        clear_company_dna_bundle_cache(None)
        clear_role_impact_bundle_cache(None)
        clear_icp_bundle_cache(None)
        clear_pitch_bundle_cache(None)
        return
    slug = module_slug(module_title or "") if module_title else None
    if slug == "company_dna":
        from hatch.company_dna import clear_company_dna_bundle_cache

        clear_company_dna_bundle_cache(organization_id)
    elif slug == "role":
        from hatch.role_impact import clear_role_impact_bundle_cache

        clear_role_impact_bundle_cache(organization_id)
    elif slug == "icp":
        from hatch.icp_understanding import clear_icp_bundle_cache

        clear_icp_bundle_cache(organization_id)
    elif slug == "pitch":
        from hatch.pitch import clear_pitch_bundle_cache

        clear_pitch_bundle_cache(organization_id)
    elif slug:
        _BUNDLE_CACHE.pop(f"{organization_id}:{slug}", None)


async def payload_for_module_block(
    organization_id: UUID,
    module_title: str,
    block_type: str,
) -> Optional[Dict[str, Any]]:
    slug = module_slug(module_title)
    if not slug:
        return None

    if block_type == "intro":
        return await build_module_intro(organization_id, module_title)

    # Modules 1–4 use dedicated block type sets
    if slug == "company_dna":
        from hatch.company_dna import (
            COMPANY_DNA_BLOCK_TYPES,
            payload_for_company_dna_block,
        )

        if block_type in COMPANY_DNA_BLOCK_TYPES:
            return await payload_for_company_dna_block(organization_id, block_type)
    elif slug == "role":
        from hatch.role_impact import (
            ROLE_IMPACT_BLOCK_TYPES,
            payload_for_role_impact_block,
        )

        if block_type in ROLE_IMPACT_BLOCK_TYPES:
            return await payload_for_role_impact_block(organization_id, block_type)
    elif slug == "icp":
        from hatch.icp_understanding import (
            ICP_BLOCK_TYPES,
            payload_for_icp_block,
        )

        if block_type in ICP_BLOCK_TYPES:
            return await payload_for_icp_block(organization_id, block_type)
    elif slug == "pitch":
        from hatch.pitch import PITCH_BLOCK_TYPES, payload_for_pitch_block

        if block_type in PITCH_BLOCK_TYPES:
            return await payload_for_pitch_block(organization_id, block_type)

    bundle = await generate_module_bundle(organization_id, module_title)
    return bundle.get(block_type)


async def build_module_intro(organization_id: UUID, module_title: str) -> Dict[str, Any]:
    from app.features.company_dna.company_overview_module import (
        build_company_overview_intro_payload,
    )
    from app.features.company_dna.icp_module import build_icp_intro_payload
    from app.features.company_dna.pitch_module import build_pitch_intro_payload
    from app.features.company_dna.role_impact_module import build_role_impact_intro_payload

    if is_company_overview_module(module_title):
        return await build_company_overview_intro_payload(organization_id)
    if is_role_impact_module(module_title):
        return await build_role_impact_intro_payload(organization_id)
    if is_icp_module(module_title):
        return await build_icp_intro_payload(organization_id)
    if is_pitch_module(module_title):
        return await build_pitch_intro_payload(organization_id)

    spec = next(
        (
            s
            for s in NEW_HIRE_MODULE_SPECS
            if s["title"].lower() == (module_title or "").strip().lower()
        ),
        None,
    )
    title = (module_title or "Module").strip()
    learn = [
        f"core skills for {title.lower()}",
        "customer-focused communication",
        "guided practice with coaching",
        "voice certification",
    ]
    return {
        "title": title.split()[0] if title else "Module",
        "titleAccent": " ".join(title.split()[1:]) if len(title.split()) > 1 else "",
        "subtitle": f"Grounded in your Company Information — {title}.",
        "body": f"This module builds practical skills for {title.lower()} with live practice and certification.",
        "floorLabel": title,
        "missionTitle": "In this module, you'll learn:",
        "objectives": [{"num": f"{i+1:02d}", "text": x, "tag": ""} for i, x in enumerate(learn)],
        "reward": {
            "icon": "🎙",
            "label": "Certification",
            "text": spec.get("description", "") if spec else "Live AI voice certification.",
        },
        "accentColor": "cyan",
        "companyOverview": {
            "learnHeading": "In this module, you'll learn:",
            "learnItems": learn,
            "outcomesHeading": "By the end of this module you should be able to:",
            "outcomes": [
                "apply these skills on live calls",
                "communicate clearly and professionally",
                "pass the module voice certification",
            ],
            "certificationHeading": "Certification preview",
            "certificationIntro": (
                spec.get("description", "Live AI certification for this module.")
                if spec
                else "Live AI certification."
            ),
            "certificationCriteriaHeading": "The AI will evaluate:",
            "certificationCriteria": ["clarity", "confidence", "customer focus", "professionalism"],
        },
    }


def all_dna_module_titles() -> Tuple[str, ...]:
    return tuple(s["title"] for s in NEW_HIRE_MODULE_SPECS)
