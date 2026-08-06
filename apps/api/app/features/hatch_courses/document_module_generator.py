"""
Quick Module from Document — plan block flow from pasted text, create a draft module,
then run the same two-pass content pipeline as ai_content_generator with document grounding.
"""

import json
import logging
import re
from typing import Any, Dict, List, Optional, Sequence, Tuple
from uuid import UUID

from app.config import settings
from app.database import get_db_session
from app.models.hatch_module_content_blocks import HatchModuleContentBlock, clamp_hatch_block_title
from app.models.hatch_modules import HatchModule

from .ai_content_generator import _call_llm, generate_single_screen, plan_module_content
from .ai_flow_planner import _ensure_module_assessment_before_complete
from .context_builder import build_company_context
from .course_manifest import VALID_BLOCK_TYPES
from .service import HatchCourseService

logger = logging.getLogger(__name__)

ARENA_BLOCK_TYPES = frozenset(
    {
        "arena_intro",
        "situation_brief",
        "situation_brief_2",
        "arena_call",
        "arena_mentor",
    }
)

DOC_QUICK_ALLOWED: Tuple[str, ...] = tuple(
    t for t in VALID_BLOCK_TYPES if t not in ARENA_BLOCK_TYPES
)

ACTIVITY_TYPES = frozenset(t for t in DOC_QUICK_ALLOWED if t.startswith("activity_"))

CHECKPOINT_TYPES = frozenset(t for t in DOC_QUICK_ALLOWED if t.startswith("checkpoint_"))

# All seven universal checkpoint UIs are shipped; planner may emit any of these.
CHECKPOINT_E2E_TYPES = frozenset(
    {
        "checkpoint_fill_blank",
        "checkpoint_predict_reveal",
        "checkpoint_traffic_light",
        "checkpoint_rank_priority",
        "checkpoint_build_response",
        "checkpoint_tune_the_line",
        "checkpoint_circle_category",
    }
)

READ_TYPES = frozenset({"read", "read_personality_types"})

MAX_DOCUMENT_CHARS = 48_000

FLOW_PLANNER_SYSTEM = """You are a sales training module designer for Hatch.
Given a source document and company context, design ONE linear module as an ordered list of screen types.

Return JSON only:
{
  "title": "Short module title (max 120 chars)",
  "description": "1-2 sentences what the learner will get from this module",
  "block_flow": ["intro", ... , "module_assessment", "module_assessment_report", "complete"]
}

Hard rules:
1. block_flow[0] MUST be "intro"
2. The LAST element MUST be "complete". The last three elements MUST be "module_assessment", "module_assessment_report", "complete" (voice assessment, in-flow report, completion).
3. Total length of block_flow MUST equal target_block_count exactly
4. Every block_flow[i] MUST be one of the allowed types provided in the user message (verbatim)
5. For every screen type that starts with "activity_", the two screens immediately before it MUST be
   "read" or "read_personality_types" first, then "quiz" (in that order: ... read-or-read_personality_types, quiz, activity_* ...)
6. Choose activities that fit the document: e.g. objection-heavy docs → activity_objection_autopsy or activity_call_kill;
   personality / buyer-style content → activity_personality_jukebox or activity_conversation_mix or read_personality_types;
   product / value content → activity_so_what or activity_pitch_judge;
   competitive intel → reads + quizzes plus a relevant practice activity
7. Prefer "read" unless the document is clearly about personality types (then read_personality_types is OK)
8. Do not include duplicate consecutive identical types unless pedagogically necessary
9. The module title and description MUST be derived from the SOURCE DOCUMENT content —
   not from the company context. Company context is for tone only.
   If the document is about a Kia EV9, the title must be about the Kia EV9.
10. Include micro-checkpoints when block count allows. Any checkpoint_* from the allowed
    types list may be used. Place them immediately after a "read" (or after a "quiz").
    Prefer at least one when target_block_count >= 8. Prefer variety across modules —
    do not repeat the same checkpoint type consecutively.
"""


def _truncate_document(text: str) -> str:
    t = text.strip()
    if len(t) <= MAX_DOCUMENT_CHARS:
        return t
    return t[: MAX_DOCUMENT_CHARS - 20] + "\n…[truncated]"


def _validate_block_flow(flow: Sequence[str]) -> bool:
    if not flow or len(flow) < 6:
        return False
    if flow[0] != "intro" or flow[-1] != "complete":
        return False
    if (
        len(flow) < 4
        or flow[-1] != "complete"
        or flow[-2] != "module_assessment_report"
        or flow[-3] != "module_assessment"
    ):
        return False
    allowed = set(DOC_QUICK_ALLOWED)
    for bt in flow:
        if bt not in allowed:
            return False
    for i, bt in enumerate(flow):
        if bt in ACTIVITY_TYPES:
            if i < 2:
                return False
            r, q = flow[i - 2], flow[i - 1]
            if r not in READ_TYPES or q != "quiz":
                return False
        if bt in CHECKPOINT_TYPES:
            # Light checks: must follow a read or quiz (not intro / assessment).
            if i < 1:
                return False
            prev = flow[i - 1]
            if prev not in READ_TYPES and prev != "quiz":
                return False
            if bt not in CHECKPOINT_E2E_TYPES:
                return False
    return True


def _default_block_flow(block_count: int) -> List[str]:
    """Satisfy intro, checkpoints after read/quiz, assessment + report before complete."""
    tail = ["module_assessment", "module_assessment_report", "complete"]

    # Full universal set — one of each checkpoint, interleaved (18 screens).
    all_seven = [
        "intro",
        "read",
        "checkpoint_fill_blank",
        "quiz",
        "checkpoint_predict_reveal",
        "read",
        "checkpoint_traffic_light",
        "quiz",
        "checkpoint_rank_priority",
        "read",
        "checkpoint_build_response",
        "quiz",
        "checkpoint_tune_the_line",
        "read",
        "checkpoint_circle_category",
        *tail,
    ]
    if block_count >= len(all_seven):
        extra = block_count - len(all_seven)
        body = all_seven[:-3]
        for _ in range(extra):
            body.insert(-1, "read")
        return body + tail

    if block_count <= 6:
        return ["intro", "read", "quiz", *tail]
    if block_count == 7:
        return ["intro", "read", "checkpoint_fill_blank", "quiz", *tail]
    if block_count == 8:
        return [
            "intro",
            "read",
            "checkpoint_fill_blank",
            "quiz",
            "checkpoint_predict_reveal",
            *tail,
        ]

    # 9–17: grow toward all-seven without skipping validation rules.
    mid = [
        "intro",
        "read",
        "checkpoint_fill_blank",
        "quiz",
        "checkpoint_predict_reveal",
        "read",
        "checkpoint_traffic_light",
        "quiz",
        "checkpoint_rank_priority",
        "read",
        "checkpoint_build_response",
        "quiz",
        "checkpoint_tune_the_line",
        "read",
        "checkpoint_circle_category",
        *tail,
    ]
    # Trim from the end of the learning body (keep intro + tail).
    while len(mid) > block_count and len(mid) > 6:
        # Drop the last learning block before assessment (never drop intro/tail).
        del mid[-4]
    # If still short, pad with reads before assessment.
    while len(mid) < block_count:
        mid.insert(-3, "read")
    return mid


async def _plan_flow_with_llm(
    api_key: str,
    document_text: str,
    company_context: str,
    title_hint: Optional[str],
    block_count: int,
) -> Tuple[str, str, List[str]]:
    allowed_json = json.dumps(list(DOC_QUICK_ALLOWED))
    hint_line = f"ADMIN TITLE HINT (use if sensible, otherwise derive title directly from document): {title_hint or 'none'}\n"

    user_prompt = f"""{hint_line}TARGET_BLOCK_COUNT: {block_count} (block_flow must have exactly this many entries)

ALLOWED SCREEN TYPES (use only these strings, exactly):
{allowed_json}

SOURCE DOCUMENT — THIS IS WHAT THE MODULE IS ABOUT.
Derive the title, description, and block_flow choices from this document.
If this is a product spec, the module is about that product.
If this is a competitor overview, the module is about handling that competitor.
Do NOT use the company context as the module subject:
{document_text}

COMPANY CONTEXT (for tone and sales framing only — NOT the module subject):
{company_context}

Return JSON with title, description, and block_flow."""

    data = await _call_llm(
        api_key=api_key,
        messages=[
            {"role": "system", "content": FLOW_PLANNER_SYSTEM},
            {"role": "user", "content": user_prompt},
        ],
    )
    title = str(data.get("title") or title_hint or "Quick module").strip()[:255]
    desc = str(data.get("description") or "").strip()[:2000]
    flow = data.get("block_flow")
    if not isinstance(flow, list):
        raise ValueError("Invalid planner response: block_flow missing")
    flow_str = [str(x).strip() for x in flow if str(x).strip()]
    return title, desc, flow_str


def _sanitize_title_from_doc(document_text: str, fallback: str) -> str:
    line = document_text.strip().split("\n", 1)[0].strip()
    line = re.sub(r"^#+\s*", "", line)
    if 8 <= len(line) <= 120:
        return line[:255]
    return fallback[:255]


async def create_module_from_document(
    course_id: UUID,
    organization_id: UUID,
    document_text: str,
    title_hint: Optional[str],
    block_count: int,
) -> dict:
    """
    Create a draft Hatch module with AI-generated content grounded in document_text.
    On failure after the module row exists, deletes the module.
    """
    api_key = settings.OPENAI_API_KEY
    if not api_key:
        raise ValueError("OPENAI_API_KEY not configured")

    # Flows include module_assessment_report before complete (one extra block vs legacy counts).
    if block_count in (5, 6, 7):
        block_count = block_count + 1
    if block_count not in (6, 7, 8):
        block_count = 7

    doc = _truncate_document(document_text)
    if len(doc) < 50:
        raise ValueError("Document text is too short after trimming")

    company_context = build_company_context(organization_id)
    service = HatchCourseService()

    title: str
    description: str
    block_flow: List[str]

    try:
        t, d, flow = await _plan_flow_with_llm(
            api_key, doc, company_context, title_hint, block_count
        )
        flow = _ensure_module_assessment_before_complete([str(x) for x in flow])
        if len(flow) != block_count or not _validate_block_flow(flow):
            logger.warning(
                "Document module planner produced invalid flow (len=%s); using default",
                len(flow),
            )
            block_flow = _default_block_flow(block_count)
            title = (title_hint or t or _sanitize_title_from_doc(doc, "Quick module"))[:255]
            description = d or "Generated from your document."
        else:
            block_flow = flow
            title = (title_hint or t)[:255]
            description = d
    except Exception as e:
        logger.warning("Flow planning failed, using default flow: %s", e)
        block_flow = _default_block_flow(block_count)
        title = (title_hint or _sanitize_title_from_doc(doc, "Quick module"))[:255]
        description = "Generated from your document."

    if not _validate_block_flow(block_flow):
        block_flow = _default_block_flow(block_count)

    module_payload: Dict[str, Any] = {
        "title": title,
        "description": description or None,
        "block_flow": block_flow,
        "status": "draft",
        "has_milestone_call": False,
        "has_assessment_quiz": False,
    }

    created = service.add_module(course_id, organization_id, module_payload)
    module_id = UUID(str(created["id"]))

    try:
        await _fill_module_blocks_document_grounded(
            course_id=course_id,
            module_id=module_id,
            block_flow=block_flow,
            document_text=doc,
            module_title=title,
            module_description=description or "",
            organization_id=organization_id,
        )
    except Exception:
        logger.exception(
            "Document module content generation failed; removing shell module %s", module_id
        )
        try:
            service.delete_module(course_id, module_id, organization_id)
        except Exception as del_err:
            logger.error("Failed to delete partial module %s: %s", module_id, del_err)
        raise

    course = service.get_course_for_org(course_id, organization_id)
    if not course:
        raise ValueError("Course not found after module creation")
    for m in course.get("modules", []):
        if m.get("id") == str(module_id):
            return m
    raise ValueError("Module not found after creation")


async def _fill_module_blocks_document_grounded(
    course_id: UUID,
    module_id: UUID,
    block_flow: List[str],
    document_text: str,
    module_title: str,
    module_description: str,
    organization_id: UUID,
) -> None:
    import asyncio

    api_key = settings.OPENAI_API_KEY
    if not api_key:
        raise ValueError("OPENAI_API_KEY not configured")

    # Build a document-first combined context so that even the company_context
    # param in plan_module_content and generate_single_screen is grounded in
    # the document. This is the key fix — document priority is baked into the
    # context string itself, not just passed as a separate optional param.
    base_company_context = build_company_context(organization_id)
    grounded_context = (
        f"SOURCE DOCUMENT — THIS IS THE PRIMARY SUBJECT OF THIS MODULE:\n"
        f"{document_text}\n\n"
        f"All content, examples, scenarios, and quiz questions MUST reference specific "
        f"facts from the document above — model names, prices, features, ranges, objections. "
        f"Do not substitute generic sales training examples when the document provides specifics.\n\n"
        f"COMPANY CONTEXT (sales tone and framing only — document above is the subject matter):\n"
        f"{base_company_context}"
    )

    briefs = await plan_module_content(
        api_key=api_key,
        module_title=module_title,
        module_description=module_description,
        block_flow=block_flow,
        company_context=grounded_context,
        source_document=document_text,
    )

    semaphore = asyncio.Semaphore(3)
    preceding_parts: List[str] = []
    blocks_data: List[Dict[str, Any]] = []

    for idx, (block_type, brief) in enumerate(zip(block_flow, briefs)):
        preceding = "\n".join(preceding_parts[-3:])

        payload = await generate_single_screen(
            api_key=api_key,
            block_type=block_type,
            brief=brief,
            company_context=grounded_context,
            module_title=module_title,
            preceding_context=preceding,
            semaphore=semaphore,
            source_document=document_text,
        )

        blocks_data.append(
            {
                "type": block_type,
                "title": brief.get("topic", block_type),
                "content": payload,
            }
        )
        preceding_parts.append(f"Screen {idx+1} ({block_type}): {brief.get('topic', '')}")

    with get_db_session() as db:
        module = (
            db.query(HatchModule)
            .filter(
                HatchModule.id == module_id,
                HatchModule.course_id == course_id,
            )
            .first()
        )
        if not module:
            raise ValueError("Module not found")

        db.query(HatchModuleContentBlock).filter(
            HatchModuleContentBlock.module_id == module.id
        ).delete()
        db.flush()

        for order, block_data in enumerate(blocks_data, start=1):
            block = HatchModuleContentBlock(
                module_id=module.id,
                block_type=block_data["type"],
                order_index=order,
                title=clamp_hatch_block_title(
                    str(block_data["title"]) if block_data.get("title") is not None else None
                ),
                content=block_data.get("content", {}),
            )
            db.add(block)

        module.status = "draft"
        db.flush()
