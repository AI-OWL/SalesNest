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
from uuid import UUID

import httpx

from app.config import settings
from app.database import get_db_session
from app.models.hatch_course_conversations import HatchCourseConversation
from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_modules import HatchModule

from .context_builder import build_company_context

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

            return "\n".join(lines)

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

    async def process_instruction(self, instruction: str) -> dict:
        """Process a plain English edit instruction and apply changes."""
        course_summary = self._build_course_summary()
        conversation_context = self._get_conversation_context()
        company_context = build_company_context(self.organization_id)

        system_prompt = f"""You are an AI course editor. The admin wants to modify their sales training course.
You have the current course structure, company context, and the original creation conversation for reference.

COMPANY CONTEXT:
{company_context}

CURRENT COURSE:
{course_summary}

{conversation_context}

Use the provided tools to make the requested changes. You may call multiple tools.
After making changes, provide a brief summary of what you changed."""

        try:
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
                            {"role": "user", "content": instruction},
                        ],
                        "tools": EDIT_TOOLS,
                        "tool_choice": "auto",
                        "reasoning_effort": "minimal",
                        "temperature": 0.3,
                    },
                )
                response.raise_for_status()
                data = response.json()
                message = data["choices"][0]["message"]

                changes = []
                tool_calls = message.get("tool_calls", [])

                # Snapshot modules that will be affected before applying edits
                if tool_calls:
                    self._snapshot_affected_modules(tool_calls)

                for tool_call in tool_calls:
                    func_name = tool_call["function"]["name"]
                    func_args = json.loads(tool_call["function"]["arguments"])
                    change = await self._execute_tool(func_name, func_args)
                    changes.append(change)

                # Store the edit in the editing conversation
                from app.features.hatch_courses.service import HatchCourseService

                service = HatchCourseService()
                service.append_message(self.course_id, "editing", "user", instruction)
                service.append_message(
                    self.course_id,
                    "editing",
                    "assistant",
                    json.dumps({"changes": changes}),
                )

                summary_text = message.get("content", "Changes applied successfully.")

                # Re-fetch the course for updated state
                updated_course = service.get_course(self.course_id)

                return {
                    "changes": changes,
                    "message": summary_text or f"Applied {len(changes)} change(s) to the course.",
                    "updated_course": updated_course or {},
                }

        except Exception as e:
            logger.error(f"Edit agent failed: {e}")
            raise

    def _snapshot_affected_modules(self, tool_calls: list) -> None:
        """Create snapshots for modules that will be modified by tool calls."""
        from app.features.hatch_courses.service import HatchCourseService

        service = HatchCourseService()
        snapshotted = set()

        with get_db_session() as db:
            from sqlalchemy.orm import joinedload

            modules = (
                db.query(HatchModule)
                .options(joinedload(HatchModule.content_blocks))
                .filter(HatchModule.course_id == self.course_id)
                .all()
            )
            module_by_title = {m.title.lower(): m for m in modules}

            for tool_call in tool_calls:
                func_name = tool_call["function"]["name"]
                func_args = json.loads(tool_call["function"]["arguments"])

                # Determine which module(s) are affected
                target_title = func_args.get("module_title", "").lower()
                if func_name in ("edit_module", "remove_module", "regenerate_content"):
                    module = module_by_title.get(target_title)
                    if module and str(module.id) not in snapshotted:
                        try:
                            service.create_snapshot(module.id, trigger="ai_edit")
                            snapshotted.add(str(module.id))
                        except Exception as e:
                            logger.warning(f"Failed to snapshot module before AI edit: {e}")
                elif func_name == "reorder_modules":
                    # Snapshot all modules when reordering
                    for m in modules:
                        if str(m.id) not in snapshotted:
                            try:
                                service.create_snapshot(m.id, trigger="ai_edit")
                                snapshotted.add(str(m.id))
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
                    has_milestone_call=func_args.get("has_milestone_call", False),
                    has_assessment_quiz=func_args.get("has_assessment_quiz", False),
                    status="draft",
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
