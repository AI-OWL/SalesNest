"""
Ask Hatch / rewrite selected lesson copy — scoped to one content block.
"""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, Literal, Optional
from uuid import UUID

from app.database import get_db_session
from app.features.hatch_ai.llm import openai_chat_json
from app.features.hatch_courses.context_builder import build_company_context
from app.features.hatch_courses.service import HatchCourseService
from app.models.hatch_module_content_blocks import HatchModuleContentBlock

logger = logging.getLogger(__name__)

AssistMode = Literal["ask", "rewrite", "insert"]


async def lesson_hatch_assist(
    organization_id: UUID,
    course_id: UUID,
    module_id: UUID,
    block_id: UUID,
    *,
    mode: AssistMode,
    selected_text: str,
    user_message: str = "",
    save: bool = True,
) -> Dict[str, Any]:
    """
    ask — answer a question about the selection (no DB write).
    rewrite — update the selection in block JSON per user instruction; optional save.
    insert — add new copy after selection context; optional save.
    """
    selected = (selected_text or "").strip()
    if len(selected) < 2:
        raise ValueError("Select at least a few characters in the lesson first.")

    with get_db_session() as db:
        block = (
            db.query(HatchModuleContentBlock)
            .filter(
                HatchModuleContentBlock.id == block_id,
                HatchModuleContentBlock.module_id == module_id,
            )
            .first()
        )
        if not block:
            raise ValueError("Lesson block not found")

        content = block.content if isinstance(block.content, dict) else {}
        block_type = block.block_type or ""
        module_title = ""
        from app.models.hatch_modules import HatchModule

        mod = db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if mod:
            module_title = mod.title or ""

    company_ctx = build_company_context(organization_id)
    content_json = json.dumps(content, ensure_ascii=False)[:14000]

    if mode == "ask":
        from app.prompts.coach.coach_voice import COACH_FULL_CONTRACT

        system = (
            "You are Hatch Coach helping an admin improve a lesson. "
            "Answer about the highlighted excerpt. Use Company Information for facts. "
            "Keep the learner voice as a warm teacher: explain, guide, appreciate. "
            f"Be concise and practical.\n\n{COACH_FULL_CONTRACT.strip()}"
        )
        user = f"""MODULE: {module_title}
BLOCK TYPE: {block_type}

LESSON CONTENT (JSON):
{content_json}

HIGHLIGHTED EXCERPT:
{selected[:2000]}

ADMIN QUESTION:
{(user_message or 'Explain this in plain language for a new sales rep.').strip()}

Return JSON: {{"answer": "your reply in markdown-safe plain text"}}"""
        parsed = await openai_chat_json(system, user, temperature=0.35, timeout=45.0)
        if not isinstance(parsed, dict):
            raise ValueError("Hatch could not generate an answer.")
        return {
            "mode": "ask",
            "answer": str(parsed.get("answer") or "").strip(),
            "saved": False,
        }

    action_label = "rewrite" if mode == "rewrite" else "insert"
    from app.prompts.coach.coach_voice import COACH_FULL_CONTRACT, COACH_VOICE_QUIZ_FEEDBACK

    system = (
        "You are Hatch Coach editing one lesson block for a sales training course. "
        "Return ONLY valid JSON. Preserve the exact JSON schema and keys of the lesson content; "
        "only change copy related to the highlighted excerpt or add new sibling fields the schema allows. "
        "Use Company Information — specific product, ICP, objections. "
        "Learner voice: teach the why, guide when wrong, appreciate when correct. "
        "Speakable on live calls. Never add moment captions on teaching points, and never emit "
        "meta notes like 'Focus on…' as learner-visible text.\n\n"
        f"{COACH_FULL_CONTRACT.strip()}\n\n{COACH_VOICE_QUIZ_FEEDBACK.strip()}"
    )
    instr = (user_message or "").strip() or (
        "Improve the highlighted text for a new sales rep — clearer and more buyer-focused."
    )
    user = f"""MODULE: {module_title}
BLOCK TYPE: {block_type}

COMPANY CONTEXT:
{company_ctx[:8000]}

CURRENT LESSON CONTENT (full JSON — preserve structure):
{content_json}

HIGHLIGHTED EXCERPT TO {action_label.upper()}:
{selected[:2500]}

ADMIN INSTRUCTION:
{instr}

Return JSON:
{{
  "content": {{ ...complete updated lesson content object, same top-level shape as input... }},
  "summary": "one sentence describing what you changed"
}}"""
    parsed = await openai_chat_json(system, user, temperature=0.32, timeout=90.0)
    if not isinstance(parsed, dict) or not isinstance(parsed.get("content"), dict):
        raise ValueError("Hatch could not update the lesson content.")

    new_content = parsed["content"]
    bt = str(block_type or "")
    if bt == "read" or bt.startswith("read_"):
        from app.features.hatch_courses.tutor_enrichments.short_reads import shorten_read_payload

        new_content = shorten_read_payload(new_content)
    # Preserve admin notes if present
    if isinstance(content, dict) and content.get("library_admin_context"):
        new_content["library_admin_context"] = content.get("library_admin_context")

    saved = False
    if save:
        svc = HatchCourseService()
        try:
            svc.create_snapshot(module_id, trigger="lesson_hatch_assist")
        except Exception:
            logger.warning("snapshot before lesson_hatch_assist failed", exc_info=True)
        svc.update_content_block(module_id, block_id, {"content": new_content})
        saved = True

    return {
        "mode": mode,
        "content": new_content,
        "summary": str(parsed.get("summary") or "").strip(),
        "saved": saved,
    }
