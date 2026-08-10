"""
Edit Agent - AI-assisted course editing using tool calls.

Receives plain English instructions and applies structured changes
to the course using function-call-like tool definitions.

Uses GPT-5-mini with reasoning_effort: "minimal" for understanding edit requests.
Has full conversation history from the creation phase for context.
Follows stateless pattern with get_db_session() per method.
"""

import json
import logging
import re
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

import httpx

from app.config import settings
from app.database import get_db_session
from app.models.hatch_course_conversations import HatchCourseConversation
from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_content_blocks import HatchModuleContentBlock, clamp_hatch_block_title
from app.models.hatch_modules import HatchModule

from .block_registry import build_block_catalog_prompt
from .context_builder import build_company_context
from .module_voice_defaults import ensure_end_of_module_voice_practice

logger = logging.getLogger(__name__)

# Tool definitions for the edit agent (OpenAI function calling format)
EDIT_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "add_module",
            "description": "Add a new module to the course",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string", "description": "Module title"},
                    "description": {
                        "type": "string",
                        "description": "Module description",
                    },
                    "order_index": {
                        "type": "integer",
                        "description": "Position in course (1-based)",
                    },
                    "has_milestone_call": {"type": "boolean"},
                    "has_assessment_quiz": {"type": "boolean"},
                },
                "required": ["title", "description"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "remove_module",
            "description": "Remove a module from the course",
            "parameters": {
                "type": "object",
                "properties": {
                    "module_title": {
                        "type": "string",
                        "description": "Title of module to remove",
                    },
                },
                "required": ["module_title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "edit_module",
            "description": "Edit a module's title, description, or flags",
            "parameters": {
                "type": "object",
                "properties": {
                    "module_title": {
                        "type": "string",
                        "description": "Current title of module to edit",
                    },
                    "new_title": {"type": "string"},
                    "new_description": {"type": "string"},
                    "has_milestone_call": {"type": "boolean"},
                    "has_assessment_quiz": {"type": "boolean"},
                    "is_required": {"type": "boolean"},
                },
                "required": ["module_title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "reorder_modules",
            "description": "Reorder modules in the course",
            "parameters": {
                "type": "object",
                "properties": {
                    "module_order": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "List of module titles in desired order",
                    },
                },
                "required": ["module_order"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "regenerate_content",
            "description": "Regenerate all content for a specific module",
            "parameters": {
                "type": "object",
                "properties": {
                    "module_title": {
                        "type": "string",
                        "description": "Title of module to regenerate",
                    },
                    "guidance": {
                        "type": "string",
                        "description": "Optional guidance for regeneration",
                    },
                },
                "required": ["module_title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "add_content_block",
            "description": "Add a content block to a module",
            "parameters": {
                "type": "object",
                "properties": {
                    "module_title": {
                        "type": "string",
                        "description": "Title of the module to add the block to",
                    },
                    "block_type": {
                        "type": "string",
                        "enum": [
                            "intro",
                            "read",
                            "quiz",
                            "complete",
                            "activity_so_what",
                            "activity_pitch_judge",
                            "activity_signal_decoder",
                            "activity_call_kill",
                            "activity_objection_autopsy",
                            "activity_qualification_funnel",
                            "activity_linkedin_autopsy",
                            "activity_personality_jukebox",
                            "activity_iceberg_dig",
                            "activity_push_or_pause",
                            "activity_wire_tap",
                            "activity_conversation_mix",
                            "read_personality_types",
                            "note_icp_verify",
                            "note_personality_adapt",
                            "arena_intro",
                            "situation_brief",
                            "situation_brief_2",
                            "arena_call",
                            "arena_mentor",
                        ],
                        "description": "Type of content block (screen type)",
                    },
                    "title": {
                        "type": "string",
                        "description": "Block title (optional)",
                    },
                    "content": {
                        "type": "object",
                        "description": "Block content matching the block type's schema",
                    },
                    "position": {
                        "type": "string",
                        "enum": ["start", "end"],
                        "description": "Where to insert the block (default: end)",
                    },
                },
                "required": ["module_title", "block_type", "content"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "remove_content_block",
            "description": "Remove a content block from a module",
            "parameters": {
                "type": "object",
                "properties": {
                    "module_title": {
                        "type": "string",
                        "description": "Title of the module containing the block",
                    },
                    "block_order_index": {
                        "type": "integer",
                        "description": "1-based position of the block in the module's block list",
                    },
                },
                "required": ["module_title", "block_order_index"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "edit_content_block",
            "description": "Edit an existing content block's content or title",
            "parameters": {
                "type": "object",
                "properties": {
                    "module_title": {
                        "type": "string",
                        "description": "Title of the module containing the block",
                    },
                    "block_order_index": {
                        "type": "integer",
                        "description": "1-based position of the block in the module's block list",
                    },
                    "content": {
                        "type": "object",
                        "description": "New content fields to merge into the existing block content",
                    },
                    "new_title": {
                        "type": "string",
                        "description": "New title for the block (optional)",
                    },
                },
                "required": ["module_title", "block_order_index", "content"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "ask_clarifying_question",
            "description": "Ask the admin a clarifying question when the instruction is ambiguous. IMPORTANT: Put choice options in the 'options' array parameter, NOT in the question text. The options are rendered as clickable buttons in the UI.",
            "parameters": {
                "type": "object",
                "properties": {
                    "question": {
                        "type": "string",
                        "description": "The clarifying question text only. Do NOT list options here — use the options parameter instead.",
                    },
                    "options": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "2-5 short clickable options (under 10 words each). ALWAYS provide these when the question has a finite set of likely answers. These render as buttons the admin can click.",
                    },
                    "allow_multiple": {
                        "type": "boolean",
                        "description": "Whether the admin can select multiple options. Default false.",
                    },
                },
                "required": ["question"],
            },
        },
    },
]


class EditAgent:
    """
    AI agent that processes plain English edit instructions
    and applies structured changes to the course.
    """

    def __init__(self, course_id: UUID, organization_id: UUID):
        self.course_id = course_id
        self.organization_id = organization_id
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    def _build_course_summary(self) -> str:
        """Build a text summary of the current course structure."""
        with get_db_session() as db:
            from sqlalchemy.orm import joinedload

            course = (
                db.query(HatchCourse)
                .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
                .filter(HatchCourse.id == self.course_id)
                .first()
            )
            if not course:
                return "Course not found."

            lines = [f"COURSE: {course.title}"]
            lines.append(f"DESCRIPTION: {course.description or 'None'}")
            lines.append(f"STATUS: {course.status}")
            lines.append(f"\nMODULES ({len(course.modules)}):")

            for m in sorted(course.modules, key=lambda x: x.order_index):
                flags = []
                if m.has_milestone_call:
                    flags.append("milestone_call")
                if m.has_assessment_quiz:
                    flags.append("assessment_quiz")
                if not m.is_required:
                    flags.append("optional")
                flag_str = f" [{', '.join(flags)}]" if flags else ""
                blocks_count = len(m.content_blocks) if m.content_blocks else 0
                lines.append(
                    f"  {m.order_index}. {m.title} ({m.status}, {blocks_count} blocks){flag_str}"
                )
                if m.description:
                    lines.append(f"     {m.description[:100]}...")
                if m.content_blocks:
                    lines.append("     Blocks:")
                    for pos, b in enumerate(
                        sorted(m.content_blocks, key=lambda x: x.order_index), start=1
                    ):
                        b_title = b.title or "(untitled)"
                        detail = self._block_detail(b)
                        lines.append(f"       Block #{pos}. [{b.block_type}] {b_title}{detail}")

            return "\n".join(lines)

    def _get_editing_messages(self) -> list[dict]:
        """Load editing conversation history as OpenAI-compatible messages."""
        with get_db_session() as db:
            convo = (
                db.query(HatchCourseConversation)
                .filter(
                    HatchCourseConversation.course_id == self.course_id,
                    HatchCourseConversation.conversation_type == "editing",
                )
                .first()
            )
            if not convo or not convo.messages:
                return []
            return [
                {"role": msg["role"], "content": msg["content"]}
                for msg in convo.messages
                if msg.get("role") in ("user", "assistant")
            ]

    def _get_conversation_context(self) -> str:
        """Get the creation conversation for context."""
        with get_db_session() as db:
            convo = (
                db.query(HatchCourseConversation)
                .filter(
                    HatchCourseConversation.course_id == self.course_id,
                    HatchCourseConversation.conversation_type == "creation",
                )
                .first()
            )
            if not convo or not convo.messages:
                return "No creation conversation available."

            lines = ["CREATION CONVERSATION:"]
            for msg in convo.messages:
                if msg["role"] == "user":
                    lines.append(f"  Admin: {msg['content'][:200]}")
                elif msg["role"] == "assistant" and not msg["content"].startswith("[SCAFFOLDING]"):
                    lines.append(f"  Agent: {msg['content'][:200]}")
            return "\n".join(lines)

    @staticmethod
    def _block_detail(block) -> str:
        """Return a short content hint for a block to help the model identify it."""
        c = block.content if isinstance(block.content, dict) else {}
        bt = block.block_type

        if bt == "quiz":
            qs = c.get("questions", [])
            opts = len(qs[0].get("options", [])) if qs else 0
            return f" — {len(qs)} questions, {opts} options each"
        elif bt == "game_plan":
            comparisons = c.get("comparisons", c.get("objectives", []))
            return f" — {len(comparisons)} comparisons" if comparisons else ""
        elif bt == "interactive_call":
            scenario = c.get("scenario", "")
            dur = c.get("duration_seconds", 0)
            snippet = scenario[:60] + "..." if len(scenario) > 60 else scenario
            return f' — call scenario: "{snippet}" ({dur}s)' if scenario else ""
        elif bt in ("read", "reading", "read_personality_types"):
            body = c.get("body", c.get("markdown", ""))
            if not body:
                blocks = c.get("blocks") or []
                if blocks and isinstance(blocks[0], dict):
                    body = str(blocks[0].get("content") or "")
            words = len(body.split()) if body else 0
            return f" — {words} words"
        elif bt == "note_icp_verify":
            n = len(c.get("fields") or [])
            return f" — {n} ICP field(s)"
        elif bt == "note_personality_adapt":
            n = len(c.get("personalityTypes") or [])
            return f" — {n} personality label(s)"
        elif bt == "intro":
            body = c.get("body", c.get("markdown", ""))
            words = len(body.split()) if body else 0
            return f" — {words} words"
        elif bt == "reflection":
            prompt = c.get("prompt", c.get("markdown", ""))
            snippet = prompt[:60] + "..." if len(prompt) > 60 else prompt
            return f' — "{snippet}"' if prompt else ""
        elif bt == "debrief":
            email = c.get("consequenceEmail", c.get("markdown", ""))
            words = len(email.split()) if email else 0
            return f" — {words} words"
        return ""

    @staticmethod
    def _extract_inline_options(text: str) -> Tuple[str, Optional[List[str]]]:
        """Extract options embedded in question text as a fallback.

        Handles patterns like:
          - "Question? Pick one: - Option A - Option B - Option C"
          - "Question? (A) Option A (B) Option B (C) Option C"
          - "Question?\n1. Option A\n2. Option B\n3. Option C"
          - "Question?\n- Option A\n- Option B"
        Returns (cleaned_question, options_list_or_None).
        """
        # Pattern 1: "Pick one:" / "Choose:" / "Options:" followed by dash-separated items
        pick_match = re.split(
            r"\s*(?:Pick one|Choose one|Choose|Options|Select one)\s*:\s*",
            text,
            maxsplit=1,
            flags=re.IGNORECASE,
        )
        if len(pick_match) == 2:
            question = pick_match[0].strip()
            rest = pick_match[1].strip()
            # Split on " - " or "\n- " patterns
            items = re.split(r"\s*[-–]\s+", rest)
            items = [item.strip().rstrip(".") for item in items if item.strip()]
            if len(items) >= 2:
                return question, items

        # Pattern 2: "(A)" / "(1)" style markers
        marker_items = re.findall(
            r"(?:\([A-Za-z0-9]\)|[A-Za-z0-9][\.\)])\s*(.+?)(?=(?:\([A-Za-z0-9]\)|[A-Za-z0-9][\.\)])\s|\Z)",
            text,
            flags=re.DOTALL,
        )
        if len(marker_items) >= 2:
            # Remove everything after the first marker from the question
            first_marker = re.search(r"(?:\([A-Za-z]\)|[A-Za-z][\.\)])\s", text)
            if first_marker:
                question = text[: first_marker.start()].strip().rstrip(":")
                items = [item.strip().rstrip(".") for item in marker_items]
                if question and all(len(i) < 100 for i in items):
                    return question, items

        # Pattern 3: Newline-separated with bullets/numbers
        lines = text.split("\n")
        if len(lines) >= 3:
            bullet_lines = []
            question_lines = []
            for line in lines:
                stripped = line.strip()
                if re.match(r"^[-–•*]\s+", stripped) or re.match(r"^\d+[\.\)]\s+", stripped):
                    cleaned = re.sub(r"^[-–•*\d\.\)]+\s+", "", stripped).rstrip(".")
                    if cleaned:
                        bullet_lines.append(cleaned)
                else:
                    if not bullet_lines:
                        question_lines.append(stripped)
            if len(bullet_lines) >= 2:
                question = " ".join(question_lines).strip()
                return question, bullet_lines

        return text, None

    def _get_affected_module(self, func_args: dict) -> Optional[Dict[str, Any]]:
        """Serialize the module affected by a tool call (fresh DB read)."""
        module_title = func_args.get("module_title")
        if not module_title:
            return None

        from sqlalchemy import func as sql_func
        from sqlalchemy.orm import joinedload

        with get_db_session() as db:
            module = (
                db.query(HatchModule)
                .options(joinedload(HatchModule.content_blocks))
                .filter(
                    HatchModule.course_id == self.course_id,
                    sql_func.lower(HatchModule.title) == module_title.lower(),
                )
                .first()
            )
            if not module:
                return None

            from app.features.hatch_courses.service import HatchCourseService

            return HatchCourseService._serialize_module(module)

    async def process_instruction_streaming(self, instruction: str):
        """Process an edit instruction, yielding SSE events as progress is made."""
        course_summary = self._build_course_summary()
        conversation_context = self._get_conversation_context()
        company_context = build_company_context(self.organization_id)
        block_catalog = build_block_catalog_prompt()

        system_prompt = f"""You are an AI course editor. The admin wants to modify their sales training course.

Before making any changes, consider whether the instruction is specific enough to act on.
If it is vague or could be interpreted multiple ways, use the ask_clarifying_question tool to ask what the admin means.

IMPORTANT: When using ask_clarifying_question, put options in the "options" parameter as an array — do NOT list them in the question text.
The options are rendered as clickable buttons in the UI. The question text should be just the question itself.

Good example:
  question: "What would you like to improve?"
  options: ["Shorten content", "Improve clarity & examples", "Add more interactive practice", "Update tone & engagement"]

Bad example (do NOT do this):
  question: "What would you like to improve? Pick one: - Shorten content - Improve clarity - Add practice"
  (This puts options in the question text instead of the options parameter)

When you ask a clarifying question, do not also call other tools — ask first, then act after the admin responds.

COMPANY CONTEXT:
{company_context}

CURRENT COURSE:
{course_summary}

{conversation_context}

{block_catalog}

Use the provided tools to make the requested changes. You may call multiple tools.
When adding or editing content blocks, use the block catalog above to produce content matching the expected schema for that block type.

CRITICAL: When calling edit_content_block, you MUST include the "content" parameter with the actual new/updated fields.
For example, to edit an intro block's text, pass: content={{"body": "your new longer text here...", "whatYoullDo": ["bullet 1", ...]}}
Do NOT omit the "content" parameter — a call with only "new_title" will not change the block's text.
Always write out the full new text for any field you want to change.

IMPORTANT: When using edit_content_block or remove_content_block, the block_order_index refers to the Block # shown in the listing above.
Look up the correct Block # by matching the block_type (e.g. [quiz], [read], [interactive_call]), NOT any numbers in the admin's instruction.
For example, "make the quiz have 6 questions" means find the block with type [quiz] and note its Block # — the "6" is the desired question count, not the block index.

After making changes, provide a brief summary of what you changed."""

        # Yield thinking event immediately
        yield {"event_type": "thinking", "message": "Analyzing your request..."}

        try:
            editing_history = self._get_editing_messages()

            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-5-mini-2025-08-07",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            *editing_history,
                            {"role": "user", "content": instruction},
                        ],
                        "tools": EDIT_TOOLS,
                        "tool_choice": "auto",
                        "reasoning_effort": "medium",
                    },
                )
                if response.status_code != 200:
                    logger.error(f"OpenAI API error {response.status_code}: {response.text}")
                    response.raise_for_status()
                data = response.json()
                message = data["choices"][0]["message"]

                from app.features.hatch_courses.service import HatchCourseService

                service = HatchCourseService()

                tool_calls = message.get("tool_calls", [])

                # Check for clarifying question tool call
                clarification_calls = [
                    tc for tc in tool_calls if tc["function"]["name"] == "ask_clarifying_question"
                ]
                if clarification_calls:
                    question_args = json.loads(clarification_calls[0]["function"]["arguments"])
                    question_text = question_args.get("question", "Could you clarify?")
                    options = question_args.get("options")
                    allow_multiple = question_args.get("allow_multiple", False)

                    if not options:
                        question_text, options = self._extract_inline_options(question_text)

                    service.append_message(self.course_id, "editing", "user", instruction)
                    service.append_message(self.course_id, "editing", "assistant", question_text)

                    yield {
                        "event_type": "clarification",
                        "message": question_text,
                        "options": options,
                        "allow_multiple": allow_multiple,
                    }
                    return

                # Handle text-only response (no tool calls)
                if not tool_calls and message.get("content"):
                    content_text = message["content"]
                    cleaned_text, parsed_options = self._extract_inline_options(content_text)

                    service.append_message(self.course_id, "editing", "user", instruction)
                    service.append_message(self.course_id, "editing", "assistant", cleaned_text)

                    yield {
                        "event_type": "clarification",
                        "message": cleaned_text,
                        "options": parsed_options,
                        "allow_multiple": False,
                    }
                    return

                # Snapshot affected modules before applying edits
                changes = []
                if tool_calls:
                    self._snapshot_affected_modules(tool_calls)

                total_tools = len(tool_calls)
                for idx, tool_call in enumerate(tool_calls):
                    func_name = tool_call["function"]["name"]
                    func_args = json.loads(tool_call["function"]["arguments"])

                    yield {
                        "event_type": "tool_start",
                        "tool_name": func_name,
                        "tool_index": idx,
                        "total_tools": total_tools,
                    }

                    change = await self._execute_tool(func_name, func_args)
                    changes.append(change)

                    # Get updated module for live preview
                    updated_module = None
                    if func_name not in ("reorder_modules", "add_module"):
                        updated_module = self._get_affected_module(func_args)

                    yield {
                        "event_type": "tool_complete",
                        "change": change,
                        "tool_index": idx,
                        "total_tools": total_tools,
                        "updated_module": updated_module,
                    }

                summary_text = message.get("content", "Changes applied successfully.")

                # Store the edit in the editing conversation
                service.append_message(self.course_id, "editing", "user", instruction)
                service.append_message(
                    self.course_id,
                    "editing",
                    "assistant",
                    summary_text or f"Applied {len(changes)} change(s) to the course.",
                )

                # Re-fetch the course for updated state
                updated_course = service.get_course(self.course_id)

                yield {
                    "event_type": "complete",
                    "changes": changes,
                    "message": summary_text or f"Applied {len(changes)} change(s) to the course.",
                    "updated_course": updated_course or {},
                }

        except Exception as e:
            logger.error(f"Edit agent streaming failed: {e}")
            yield {"event_type": "error", "message": str(e)}

    async def process_instruction(self, instruction: str) -> dict:
        """Process a plain English edit instruction and apply changes."""
        course_summary = self._build_course_summary()
        conversation_context = self._get_conversation_context()
        company_context = build_company_context(self.organization_id)

        block_catalog = build_block_catalog_prompt()

        system_prompt = f"""You are an AI course editor. The admin wants to modify their sales training course.

Before making any changes, consider whether the instruction is specific enough to act on.
If it is vague or could be interpreted multiple ways, use the ask_clarifying_question tool to ask what the admin means.

IMPORTANT: When using ask_clarifying_question, put options in the "options" parameter as an array — do NOT list them in the question text.
The options are rendered as clickable buttons in the UI. The question text should be just the question itself.

Good example:
  question: "What would you like to improve?"
  options: ["Shorten content", "Improve clarity & examples", "Add more interactive practice", "Update tone & engagement"]

Bad example (do NOT do this):
  question: "What would you like to improve? Pick one: - Shorten content - Improve clarity - Add practice"
  (This puts options in the question text instead of the options parameter)

When you ask a clarifying question, do not also call other tools — ask first, then act after the admin responds.

COMPANY CONTEXT:
{company_context}

CURRENT COURSE:
{course_summary}

{conversation_context}

{block_catalog}

Use the provided tools to make the requested changes. You may call multiple tools.
When adding or editing content blocks, use the block catalog above to produce content matching the expected schema for that block type.

CRITICAL: When calling edit_content_block, you MUST include the "content" parameter with the actual new/updated fields.
For example, to edit an intro block's text, pass: content={{"body": "your new longer text here...", "whatYoullDo": ["bullet 1", ...]}}
Do NOT omit the "content" parameter — a call with only "new_title" will not change the block's text.
Always write out the full new text for any field you want to change.

IMPORTANT: When using edit_content_block or remove_content_block, the block_order_index refers to the Block # shown in the listing above.
Look up the correct Block # by matching the block_type (e.g. [quiz], [read], [interactive_call]), NOT any numbers in the admin's instruction.
For example, "make the quiz have 6 questions" means find the block with type [quiz] and note its Block # — the "6" is the desired question count, not the block index.

After making changes, provide a brief summary of what you changed."""

        try:
            editing_history = self._get_editing_messages()

            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-5-mini-2025-08-07",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            *editing_history,
                            {"role": "user", "content": instruction},
                        ],
                        "tools": EDIT_TOOLS,
                        "tool_choice": "auto",
                        "reasoning_effort": "medium",
                    },
                )
                if response.status_code != 200:
                    logger.error(f"OpenAI API error {response.status_code}: {response.text}")
                    response.raise_for_status()
                data = response.json()
                message = data["choices"][0]["message"]

                from app.features.hatch_courses.service import HatchCourseService

                service = HatchCourseService()

                tool_calls = message.get("tool_calls", [])

                # Check for clarifying question tool call
                clarification_calls = [
                    tc for tc in tool_calls if tc["function"]["name"] == "ask_clarifying_question"
                ]
                if clarification_calls:
                    question_args = json.loads(clarification_calls[0]["function"]["arguments"])
                    question_text = question_args.get("question", "Could you clarify?")
                    options = question_args.get("options")
                    allow_multiple = question_args.get("allow_multiple", False)

                    # Fallback: if the model embedded options in the question text
                    # instead of the options parameter, parse them out
                    if not options:
                        question_text, options = self._extract_inline_options(question_text)

                    # Store exchange in editing conversation
                    service.append_message(self.course_id, "editing", "user", instruction)
                    service.append_message(self.course_id, "editing", "assistant", question_text)

                    updated_course = service.get_course(self.course_id)
                    return {
                        "changes": [],
                        "message": question_text,
                        "response_type": "clarification",
                        "options": options,
                        "allow_multiple": allow_multiple,
                        "updated_course": updated_course or {},
                    }

                # Handle text-only response (no tool calls)
                if not tool_calls and message.get("content"):
                    content_text = message["content"]

                    # Try to extract inline options from text response
                    cleaned_text, parsed_options = self._extract_inline_options(content_text)

                    service.append_message(self.course_id, "editing", "user", instruction)
                    service.append_message(self.course_id, "editing", "assistant", cleaned_text)

                    updated_course = service.get_course(self.course_id)
                    return {
                        "changes": [],
                        "message": cleaned_text,
                        "response_type": "clarification",
                        "options": parsed_options,
                        "allow_multiple": False,
                        "updated_course": updated_course or {},
                    }

                # Snapshot modules that will be affected before applying edits
                changes = []
                if tool_calls:
                    self._snapshot_affected_modules(tool_calls)

                for tool_call in tool_calls:
                    func_name = tool_call["function"]["name"]
                    func_args = json.loads(tool_call["function"]["arguments"])
                    change = await self._execute_tool(func_name, func_args)
                    changes.append(change)

                summary_text = message.get("content", "Changes applied successfully.")

                # Store the edit in the editing conversation
                service.append_message(self.course_id, "editing", "user", instruction)
                service.append_message(
                    self.course_id,
                    "editing",
                    "assistant",
                    summary_text or f"Applied {len(changes)} change(s) to the course.",
                )

                # Re-fetch the course for updated state
                updated_course = service.get_course(self.course_id)

                return {
                    "changes": changes,
                    "message": summary_text or f"Applied {len(changes)} change(s) to the course.",
                    "response_type": "changes",
                    "updated_course": updated_course or {},
                }

        except Exception as e:
            logger.error(f"Edit agent failed: {e}")
            raise

    def _snapshot_affected_modules(self, tool_calls: list) -> None:
        """Create snapshots for modules that will be modified by tool calls."""
        from app.features.hatch_courses.service import HatchCourseService

        service = HatchCourseService()

        # Query only scalar values (id, title) to avoid loading full ORM objects
        # that could get flushed with stale/null values on session commit.
        module_id_by_title: dict[str, UUID] = {}
        all_module_ids: list[UUID] = []
        with get_db_session() as db:
            rows = (
                db.query(HatchModule.id, HatchModule.title)
                .filter(HatchModule.course_id == self.course_id)
                .all()
            )
            for mid, mtitle in rows:
                module_id_by_title[mtitle.lower()] = mid
                all_module_ids.append(mid)

        # Create snapshots outside the query session
        snapshotted: set[str] = set()
        for tool_call in tool_calls:
            func_name = tool_call["function"]["name"]
            func_args = json.loads(tool_call["function"]["arguments"])

            target_title = func_args.get("module_title", "").lower()
            if func_name in (
                "edit_module",
                "remove_module",
                "regenerate_content",
                "add_content_block",
                "remove_content_block",
                "edit_content_block",
            ):
                module_id = module_id_by_title.get(target_title)
                if module_id and str(module_id) not in snapshotted:
                    try:
                        service.create_snapshot(module_id, trigger="ai_edit")
                        snapshotted.add(str(module_id))
                    except Exception as e:
                        logger.warning(f"Failed to snapshot module before AI edit: {e}")
            elif func_name == "reorder_modules":
                for mid in all_module_ids:
                    if str(mid) not in snapshotted:
                        try:
                            service.create_snapshot(mid, trigger="ai_edit")
                            snapshotted.add(str(mid))
                        except Exception as e:
                            logger.warning(f"Failed to snapshot module before AI edit: {e}")

    async def _execute_tool(self, func_name: str, func_args: dict) -> dict:
        """Execute a tool call and return a change record."""
        with get_db_session() as db:
            from sqlalchemy import func as sql_func
            from sqlalchemy.orm import joinedload

            modules = (
                db.query(HatchModule)
                .options(joinedload(HatchModule.content_blocks))
                .filter(HatchModule.course_id == self.course_id)
                .order_by(HatchModule.order_index)
                .all()
            )
            # Backfill null boolean defaults to prevent NOT NULL violations
            for m in modules:
                if m.is_required is None:
                    m.is_required = True
                if m.has_milestone_call is None:
                    m.has_milestone_call = False
                if m.has_assessment_quiz is None:
                    m.has_assessment_quiz = False

            module_by_title = {m.title.lower(): m for m in modules}

            if func_name == "add_module":
                # Auto-assign order_index if not provided
                order_index = func_args.get("order_index")
                if order_index is None:
                    max_order = (
                        db.query(sql_func.max(HatchModule.order_index))
                        .filter(HatchModule.course_id == self.course_id)
                        .scalar()
                    )
                    order_index = (max_order or 0) + 1

                module = HatchModule(
                    course_id=self.course_id,
                    title=func_args["title"],
                    description=func_args.get("description", ""),
                    order_index=order_index,
                    is_required=True,
                    has_milestone_call=func_args.get("has_milestone_call", False),
                    has_assessment_quiz=func_args.get("has_assessment_quiz", False),
                    status="draft",
                    module_metadata=ensure_end_of_module_voice_practice(
                        {},
                        module_title=str(func_args["title"])[:255],
                    ),
                )
                db.add(module)
                db.flush()
                return {
                    "action": "add_module",
                    "target": func_args["title"],
                    "details": f"Added module '{func_args['title']}' at position {order_index}",
                }

            elif func_name == "remove_module":
                title = func_args["module_title"].lower()
                module = module_by_title.get(title)
                if module:
                    db.delete(module)
                    db.flush()
                    return {
                        "action": "remove_module",
                        "target": func_args["module_title"],
                        "details": f"Removed module '{func_args['module_title']}'",
                    }
                return {
                    "action": "remove_module",
                    "target": func_args["module_title"],
                    "details": f"Module '{func_args['module_title']}' not found",
                }

            elif func_name == "edit_module":
                title = func_args["module_title"].lower()
                module = module_by_title.get(title)
                if module:
                    updates = {}
                    if "new_title" in func_args:
                        module.title = func_args["new_title"]
                        updates["title"] = func_args["new_title"]
                    if "new_description" in func_args:
                        module.description = func_args["new_description"]
                        updates["description"] = func_args["new_description"]
                    if "has_milestone_call" in func_args:
                        module.has_milestone_call = func_args["has_milestone_call"]
                        updates["has_milestone_call"] = func_args["has_milestone_call"]
                    if "has_assessment_quiz" in func_args:
                        module.has_assessment_quiz = func_args["has_assessment_quiz"]
                        updates["has_assessment_quiz"] = func_args["has_assessment_quiz"]
                    if "is_required" in func_args:
                        module.is_required = func_args["is_required"]
                        updates["is_required"] = func_args["is_required"]
                    db.flush()
                    return {
                        "action": "edit_module",
                        "target": func_args["module_title"],
                        "details": f"Updated module: {', '.join(f'{k}={v}' for k, v in updates.items())}",
                    }
                return {
                    "action": "edit_module",
                    "target": func_args["module_title"],
                    "details": f"Module '{func_args['module_title']}' not found",
                }

            elif func_name == "reorder_modules":
                order_list = func_args.get("module_order", [])
                reorder_count = 0
                for idx, title in enumerate(order_list):
                    module = module_by_title.get(title.lower())
                    if module:
                        module.order_index = idx + 1
                        reorder_count += 1
                db.flush()
                return {
                    "action": "reorder_modules",
                    "target": "all modules",
                    "details": f"Reordered {reorder_count} modules",
                }

            elif func_name == "add_content_block":
                title = func_args["module_title"].lower()
                module = module_by_title.get(title)
                if module:
                    existing_blocks = sorted(
                        module.content_blocks or [], key=lambda x: x.order_index
                    )
                    position = func_args.get("position", "end")
                    if position == "start":
                        # Shift existing blocks up by 1
                        for blk in existing_blocks:
                            blk.order_index += 1
                        new_order = 0
                    else:
                        max_idx = max((b.order_index for b in existing_blocks), default=-1)
                        new_order = max_idx + 1

                    # Extract content — handle models that flatten fields into args
                    block_content = func_args.get("content")
                    if not isinstance(block_content, dict):
                        meta_keys = {"module_title", "block_type", "title", "position", "content"}
                        block_content = {k: v for k, v in func_args.items() if k not in meta_keys}

                    block = HatchModuleContentBlock(
                        module_id=module.id,
                        block_type=func_args["block_type"],
                        order_index=new_order,
                        title=clamp_hatch_block_title(func_args.get("title")),
                        content=block_content,
                    )
                    db.add(block)
                    db.flush()
                    return {
                        "action": "add_content_block",
                        "target": func_args["module_title"],
                        "details": f"Added [{func_args['block_type']}] block to '{func_args['module_title']}' at {position}",
                    }
                return {
                    "action": "add_content_block",
                    "target": func_args["module_title"],
                    "details": f"Module '{func_args['module_title']}' not found",
                }

            elif func_name == "remove_content_block":
                title = func_args["module_title"].lower()
                module = module_by_title.get(title)
                if module:
                    blocks = sorted(module.content_blocks or [], key=lambda x: x.order_index)
                    idx = func_args["block_order_index"] - 1  # convert 1-based to 0-based
                    if 0 <= idx < len(blocks):
                        removed = blocks[idx]
                        removed_info = f"[{removed.block_type}] {removed.title or '(untitled)'}"
                        db.delete(removed)
                        db.flush()
                        return {
                            "action": "remove_content_block",
                            "target": func_args["module_title"],
                            "details": f"Removed block {func_args['block_order_index']} ({removed_info}) from '{func_args['module_title']}'",
                        }
                    return {
                        "action": "remove_content_block",
                        "target": func_args["module_title"],
                        "details": f"Block at position {func_args['block_order_index']} not found in '{func_args['module_title']}'",
                    }
                return {
                    "action": "remove_content_block",
                    "target": func_args["module_title"],
                    "details": f"Module '{func_args['module_title']}' not found",
                }

            elif func_name == "edit_content_block":
                title = func_args["module_title"].lower()
                module = module_by_title.get(title)
                logger.info(f"[EDIT_BLOCK] func_args keys: {list(func_args.keys())}")
                logger.info(
                    f"[EDIT_BLOCK] func_args.content type: {type(func_args.get('content'))}"
                )
                logger.info(
                    f"[EDIT_BLOCK] func_args.content: {json.dumps(func_args.get('content'), default=str)[:500]}"
                )
                if module:
                    blocks = sorted(module.content_blocks or [], key=lambda x: x.order_index)
                    idx = func_args["block_order_index"] - 1  # convert 1-based to 0-based
                    if 0 <= idx < len(blocks):
                        block = blocks[idx]
                        logger.info(
                            f"[EDIT_BLOCK] block_type={block.block_type}, block_id={block.id}"
                        )
                        logger.info(
                            f"[EDIT_BLOCK] existing content keys: {list((block.content or {}).keys())}"
                        )
                        # Extract content — handle models that flatten fields into args
                        new_content = func_args.get("content")
                        if not isinstance(new_content, dict):
                            meta_keys = {
                                "module_title",
                                "block_order_index",
                                "content",
                                "new_title",
                            }
                            new_content = {k: v for k, v in func_args.items() if k not in meta_keys}
                            logger.info(
                                f"[EDIT_BLOCK] content was not dict, extracted keys: {list(new_content.keys())}"
                            )
                        logger.info(
                            f"[EDIT_BLOCK] new_content keys BEFORE normalize: {list(new_content.keys())}"
                        )
                        if not new_content:
                            logger.warning(
                                "[EDIT_BLOCK] AI sent empty content — no fields to merge!"
                            )
                            return {
                                "action": "edit_content_block",
                                "target": func_args["module_title"],
                                "details": f"No content changes provided for block {func_args['block_order_index']} [{block.block_type}] in '{func_args['module_title']}' (AI omitted content field)",
                            }
                        # Read-style screens: learner UI uses `blocks` with paragraph content
                        if block.block_type in ("read", "read_personality_types", "reading"):
                            prose = None
                            if "markdown" in new_content and "blocks" not in new_content:
                                prose = new_content.pop("markdown")
                            elif "body" in new_content and "blocks" not in new_content:
                                prose = new_content.pop("body")
                            if prose is not None:
                                new_content["blocks"] = [
                                    {"type": "paragraph", "content": prose},
                                ]
                                logger.info(
                                    "[EDIT_BLOCK] normalized prose -> blocks[] for read-type screen"
                                )
                        # Normalize: if AI sent "markdown" but block type uses "body", map it
                        if "markdown" in new_content and block.block_type in ("intro",):
                            if "body" not in new_content:
                                new_content["body"] = new_content.pop("markdown")
                                logger.info("[EDIT_BLOCK] normalized markdown -> body")
                        if "markdown" in new_content and block.block_type == "debrief":
                            if "consequenceEmail" not in new_content:
                                new_content["consequenceEmail"] = new_content.pop("markdown")
                                logger.info("[EDIT_BLOCK] normalized markdown -> consequenceEmail")
                        logger.info(
                            f"[EDIT_BLOCK] new_content keys AFTER normalize: {list(new_content.keys())}"
                        )
                        # Merge new content into existing
                        existing_content = block.content or {}
                        if not isinstance(existing_content, dict):
                            existing_content = {}
                        merged = {**existing_content, **new_content}
                        if (
                            block.block_type == "module_assessment"
                            and "scenarioBrief" in new_content
                        ):
                            from hatch.module_assessment.scope_guard import (
                                default_buyer_scenario_brief,
                                guard_assessment_llm_fields,
                            )

                            module_title = str(
                                func_args.get("module_title")
                                or existing_content.get("moduleTitle")
                                or merged.get("moduleTitle")
                                or ""
                            )
                            fallback_brief = str(
                                existing_content.get("scenarioBrief") or ""
                            ).strip() or default_buyer_scenario_brief(module_title)
                            guarded = guard_assessment_llm_fields(
                                module_title,
                                candidate_brief=(
                                    str(new_content["scenarioBrief"]).strip()
                                    if new_content.get("scenarioBrief")
                                    else None
                                ),
                                fallback_brief=fallback_brief,
                                candidate_objectives=(
                                    new_content.get("objectives")
                                    if isinstance(new_content.get("objectives"), list)
                                    else None
                                ),
                                fallback_objectives=list(existing_content.get("objectives") or []),
                                candidate_questions=(
                                    new_content.get("certificationQuestions")
                                    if isinstance(new_content.get("certificationQuestions"), list)
                                    else None
                                ),
                                fallback_questions=list(
                                    existing_content.get("certificationQuestions") or []
                                ),
                            )
                            merged["scenarioBrief"] = guarded["scenarioBrief"]
                            if guarded["objectives"]:
                                merged["objectives"] = guarded["objectives"]
                            if guarded["certificationQuestions"]:
                                merged["certificationQuestions"] = guarded["certificationQuestions"]
                        logger.info(f"[EDIT_BLOCK] merged content keys: {list(merged.keys())}")
                        logger.info(
                            f"[EDIT_BLOCK] merged 'body' preview: {str(merged.get('body', ''))[:200]}"
                        )
                        block.content = merged
                        if "new_title" in func_args:
                            block.title = clamp_hatch_block_title(func_args["new_title"])
                        # Ensure SQLAlchemy detects JSONB mutation
                        from sqlalchemy.orm.attributes import flag_modified

                        flag_modified(block, "content")
                        db.flush()
                        logger.info(
                            f"[EDIT_BLOCK] flushed. block.content keys after flush: {list(block.content.keys())}"
                        )
                        logger.info(
                            f"[EDIT_BLOCK] block.content 'body' after flush: {str(block.content.get('body', ''))[:200]}"
                        )
                        return {
                            "action": "edit_content_block",
                            "target": func_args["module_title"],
                            "details": f"Edited block {func_args['block_order_index']} [{block.block_type}] in '{func_args['module_title']}'",
                        }
                    return {
                        "action": "edit_content_block",
                        "target": func_args["module_title"],
                        "details": f"Block at position {func_args['block_order_index']} not found in '{func_args['module_title']}'",
                    }
                return {
                    "action": "edit_content_block",
                    "target": func_args["module_title"],
                    "details": f"Module '{func_args['module_title']}' not found",
                }

            elif func_name == "regenerate_content":
                title = func_args["module_title"].lower()
                module = module_by_title.get(title)
                if module:
                    # Delete existing content blocks
                    for block in list(module.content_blocks or []):
                        db.delete(block)
                    db.flush()

                    # Regenerate using ContentGenerator
                    from app.features.hatch_courses.ai_content_generator import ContentGenerator

                    generator = ContentGenerator(self.course_id, self.organization_id)
                    company_context = generator._get_company_context()
                    await generator._generate_module_content(db, module, company_context)
                    try:
                        from app.features.course_video.auto_enqueue import (
                            enqueue_module_videos_async,
                        )
                        from app.features.course_video.ensure_slots import (
                            ensure_lesson_video_slots,
                        )

                        ensure_lesson_video_slots(db, module.id)
                        db.commit()
                        await enqueue_module_videos_async(
                            organization_id=self.organization_id,
                            course_id=self.course_id,
                            module_ids=[module.id],
                            force=True,
                        )
                    except Exception as video_err:
                        logger.warning(
                            "regenerate_content video enqueue failed (non-fatal): %s",
                            video_err,
                        )
                    return {
                        "action": "regenerate_content",
                        "target": func_args["module_title"],
                        "details": f"Regenerated all content for '{func_args['module_title']}'",
                    }
                return {
                    "action": "regenerate_content",
                    "target": func_args["module_title"],
                    "details": f"Module '{func_args['module_title']}' not found",
                }

            return {
                "action": func_name,
                "target": "unknown",
                "details": f"Unknown tool: {func_name}",
            }
