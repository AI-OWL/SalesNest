"""Generate end-of-module voice practice scenario from module content."""

from __future__ import annotations

import json
from uuid import UUID

from app.database import get_db_session
from app.features.auth import AuthContext
from app.features.hatch_ai.llm import openai_chat_json
from app.models.company_dna import CompanyDna
from app.models.hatch_courses import HatchCourse
from app.models.hatch_modules import HatchModule


async def generate_module_practice_scenario(
    auth: AuthContext,
    module_id: UUID,
    industry_id: str,
) -> dict:
    with get_db_session() as db:
        mod = db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if not mod:
            raise ValueError("Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == mod.course_id).first()
        if not course or str(course.organization_id) != str(auth.org_id):
            raise ValueError("Module not in organization")
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == auth.org_id).first()
        parts: list[str] = []
        for b in sorted(mod.content_blocks, key=lambda x: x.order_index):
            t = (b.title or "") + "\n"
            c = b.content
            if isinstance(c, dict):
                t += json.dumps(c)[:8000]
            parts.append(t[:9000])
        module_blob = "\n---\n".join(parts)[:24000]

    dna_txt = ""
    if dna:
        dna_txt = f"Company: {dna.company_name}\nICP: {dna.icp_description or ''}\n"

    system = (
        "You are a sales training designer. Return ONLY valid JSON with keys: "
        "scenario_description (string), customer_persona (object with name, mood, situation), "
        "customer_opening_line (string), key_objections_to_raise (array of 3 strings), "
        "success_criteria (string), failure_signals (string), required_score (number 0-100), "
        "duration_minutes (number)."
    )
    user = f"""Industry context: {industry_id}

{dna_txt}
Module title: {mod.title}
Module description: {mod.description or ''}

Module content (blocks):
{module_blob}
"""
    data = await openai_chat_json(system, user, temperature=0.35)
    if not isinstance(data, dict):
        raise ValueError("Invalid AI response")
    return data
