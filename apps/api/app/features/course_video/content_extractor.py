"""Flatten Hatch module theory blocks into LLM-friendly source text."""

from __future__ import annotations

import json
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_modules import HatchModule


# Blocks that are interactive / not useful as video source.
_SKIP_TYPES = {
    "quiz",
    "complete",
    "arena_intro",
    "arena_call",
    "arena_mentor",
    "situation_brief",
    "situation_brief_2",
    "module_assessment",
    "module_assessment_report",
    "lesson_video",
}


def _stringify_content(content: Any, depth: int = 0) -> list[str]:
    if content is None or depth > 6:
        return []
    if isinstance(content, str):
        s = content.strip()
        return [s] if s else []
    if isinstance(content, (int, float, bool)):
        return [str(content)]
    if isinstance(content, list):
        out: list[str] = []
        for item in content:
            out.extend(_stringify_content(item, depth + 1))
        return out
    if isinstance(content, dict):
        out = []
        for key in (
            "title",
            "body",
            "label",
            "content",
            "headline",
            "quote",
            "good",
            "bad",
            "ruleLabel",
            "whatYoullDo",
            "steps",
            "bullets",
            "takeaways",
            "blocks",
            "learnItems",
            "outcomes",
            "certificationCriteria",
        ):
            if key in content:
                val = content[key]
                if key == "blocks" and isinstance(val, list):
                    for b in val:
                        out.extend(_stringify_content(b, depth + 1))
                elif isinstance(val, list):
                    for item in val:
                        if isinstance(item, str) and item.strip():
                            out.append(f"- {item.strip()}")
                        else:
                            out.extend(_stringify_content(item, depth + 1))
                else:
                    out.extend(_stringify_content(val, depth + 1))
        return out
    return []


def extract_module_source(
    db: Session,
    module_id: UUID,
) -> dict[str, Any]:
    """
    Load module + theory text for scene generation.

    Returns dict with module, course, and concatenated content string.
    """
    module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
    if not module:
        raise ValueError(f"Module not found: {module_id}")

    course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
    blocks = (
        db.query(HatchModuleContentBlock)
        .filter(HatchModuleContentBlock.module_id == module_id)
        .order_by(HatchModuleContentBlock.order_index.asc())
        .all()
    )

    sections: list[str] = []
    for block in blocks:
        bt = (block.block_type or "").strip().lower()
        if bt in _SKIP_TYPES or bt.startswith("activity_"):
            continue
        title = (block.title or bt or "Section").strip()
        lines = _stringify_content(block.content)
        if not lines:
            continue
        body = "\n".join(lines[:40])
        sections.append(f"## {title}\n{body}")

    text = "\n\n".join(sections).strip()
    if not text:
        text = (
            f"Module title: {module.title}\n"
            f"Description: {module.description or 'No description'}\n"
            "Generate a short foundational training video from the title and company context."
        )

    # Cap context size for the LLM
    if len(text) > 12000:
        text = text[:12000] + "\n…[truncated]"

    return {
        "module": module,
        "course": course,
        "content_text": text,
        "block_count": len(blocks),
    }


def company_context_blob(db: Session, organization_id: UUID) -> str:
    """Best-effort company DNA summary for grounding."""
    try:
        from app.models.company_dna import CompanyDna

        dna = (
            db.query(CompanyDna)
            .filter(CompanyDna.organization_id == organization_id)
            .order_by(CompanyDna.updated_at.desc())
            .first()
        )
        if not dna:
            return "No company DNA on file. Stay practical and general for B2B sales."

        parts = [
            f"Company: {dna.company_name or 'Unknown'}",
            f"Industry: {dna.industry or 'n/a'}",
            f"Product: {dna.product_description or 'n/a'}",
        ]
        if dna.value_propositions:
            parts.append(f"Value props: {json.dumps(dna.value_propositions)[:800]}")
        if dna.icp_profile:
            parts.append(f"ICP: {json.dumps(dna.icp_profile)[:800]}")
        return "\n".join(parts)
    except Exception:
        return "Company context unavailable."
