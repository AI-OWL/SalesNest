"""
Course Scaffolding Agent - Guided wizard that asks structured questions
and generates course scaffolding from Company DNA + admin answers.

Uses GPT-5-mini with reasoning_effort: "minimal" for both:
- The conversational wizard (contextual question generation)
- The final scaffolding generation (structured JSON output)
"""

import json
import logging
from typing import Optional, Union
from uuid import UUID

import httpx

from app.config import settings
from app.database import get_db_session
from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig
from app.models.hatch_course_conversations import HatchCourseConversation

logger = logging.getLogger(__name__)

MAX_QUESTIONS = 8
MIN_QUESTIONS = 5


class CourseScaffoldingAgent:
    """
    Manages the step-by-step guided wizard for course creation.

    Flow:
    1. Admin calls /wizard/next with an answer (or empty string for first call)
    2. Agent evaluates conversation so far
    3. If < MIN_QUESTIONS asked: returns next question
    4. If >= MIN_QUESTIONS and agent decides it has enough: generates scaffolding
    5. If >= MAX_QUESTIONS: forces scaffolding generation
    """

    def __init__(self, course_id: UUID, organization_id: UUID):
        self.course_id = course_id
        self.organization_id = organization_id
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    def _get_company_context(self) -> str:
        """Build context string from Company DNA and Hatch Config."""
        with get_db_session() as db:
            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == self.organization_id)
                .first()
            )
            config = (
                db.query(HatchConfig)
                .filter(HatchConfig.organization_id == self.organization_id)
                .first()
            )

            parts = []
            if dna:
                parts.append(f"COMPANY: {dna.company_name}")
                if dna.industry:
                    parts.append(f"INDUSTRY: {dna.industry}")
                if dna.company_description:
                    parts.append(f"DESCRIPTION: {dna.company_description}")
                if dna.icp_description:
                    parts.append(f"ICP: {dna.icp_description}")
                if dna.prospect_roles:
                    parts.append(f"PROSPECT ROLES: {', '.join(dna.prospect_roles)}")
                if dna.sales_methodology:
                    parts.append(f"SALES METHODOLOGY: {dna.sales_methodology}")
                if dna.ai_generated_objections:
                    objs = [
                        o.get("objection", "")
                        for o in dna.ai_generated_objections[:5]
                    ]
                    parts.append(f"TOP OBJECTIONS: {'; '.join(objs)}")

            if config:
                if config.sales_outcomes:
                    parts.append(
                        f"SALES OUTCOMES: {', '.join(config.sales_outcomes)}"
                    )
                if config.product_description:
                    parts.append(f"PRODUCT: {config.product_description}")
                if config.core_value_proposition:
                    parts.append(f"VALUE PROP: {config.core_value_proposition}")
                if config.training_duration:
                    parts.append(f"TRAINING DURATION: {config.training_duration}")
                if config.training_mix:
                    parts.append(f"TRAINING MIX: {json.dumps(config.training_mix)}")

            return "\n".join(parts) if parts else "No company context available."

    def _get_conversation_messages(self) -> list:
        """Get messages from the creation conversation."""
        with get_db_session() as db:
            convo = (
                db.query(HatchCourseConversation)
                .filter(
                    HatchCourseConversation.course_id == self.course_id,
                    HatchCourseConversation.conversation_type == "creation",
                )
                .first()
            )
            if not convo:
                return []
            return list(convo.messages or [])

    def _count_user_answers(self, messages: list) -> int:
        """Count how many user answers have been given."""
        return sum(1 for m in messages if m.get("role") == "user")

    def _append_message(self, role: str, content: str) -> None:
        """Append a message to the creation conversation."""
        from app.features.hatch_courses.service import HatchCourseService

        service = HatchCourseService()
        service.append_message(self.course_id, "creation", role, content)

    async def process_answer(self, answer: str) -> Union[dict, dict]:
        """
        Process the admin's answer and return the next question or scaffolding.

        Returns either:
        - WizardQuestionResponse dict (next question)
        - ScaffoldingResponse dict (generated scaffolding, when done)
        """
        # Add the user's answer (skip for first call if answer is empty)
        if answer and answer.strip():
            self._append_message("user", answer)

        messages = self._get_conversation_messages()
        answer_count = self._count_user_answers(messages)

        # If we've hit max questions, force scaffolding
        if answer_count >= MAX_QUESTIONS:
            return await self.generate_scaffolding()

        # Ask GPT-4o to decide: ask another question or generate scaffolding
        company_context = self._get_company_context()

        system_prompt = f"""You are a sales training curriculum designer helping an admin create
a new hire onboarding course. You have the company's context below.

COMPANY CONTEXT:
{company_context}

Your job is to ask the admin structured questions to understand what the course should cover.
You are conducting a guided wizard, NOT a free-form chat. Ask ONE question at a time.

Questions should cover topics like:
- Top challenges new hires face in their first month
- Which objections new hires struggle with most
- Specific product features that take longest to learn
- What a successful first call looks like at their company
- How important competitive knowledge is
- Key sales stages reps need to master
- Common mistakes new reps make
- What existing training materials exist (if any)

You have asked {answer_count} questions so far. You should ask between {MIN_QUESTIONS} and {MAX_QUESTIONS} total.

If you have enough context to design a good curriculum (at least {MIN_QUESTIONS} answers),
respond with EXACTLY: {{"ready": true, "summary": "Brief summary of what you learned"}}

Otherwise, respond with EXACTLY:
{{"ready": false, "question": "Your next question", "input_type": "text", "options": null}}

For select/multiselect questions use:
{{"ready": false, "question": "Your question", "input_type": "select" or "multiselect", "options": ["Option A", "Option B", ...]}}

IMPORTANT QUESTION FORMATTING RULES:
1. DO NOT list the options in the question text itself - they will be displayed separately as buttons
2. Use "multiselect" (not "select") when multiple answers make sense, such as:
   - "Which objections..." (reps can struggle with multiple)
   - "Which challenges..." (there can be multiple challenges)
   - "What skills..." (multiple skills may need focus)
3. Use "select" only for true single-choice questions like preferences or priorities
4. Keep questions concise and conversational

BAD example: "Which objections do new hires struggle with (select one) - 'Price', 'Competition', 'Timing'?"
GOOD example: "Which objections do new hires struggle with most?"

Return ONLY valid JSON. No extra text."""

        # Build message history for the API call
        api_messages = [{"role": "system", "content": system_prompt}]
        for msg in messages:
            if msg["role"] in ("user", "assistant"):
                api_messages.append(
                    {"role": msg["role"], "content": msg["content"]}
                )

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-5-mini-2025-08-07",
                        "messages": api_messages,
                        "response_format": {"type": "json_object"},
                        "reasoning_effort": "minimal",
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                result = json.loads(content)

                if result.get("ready"):
                    self._append_message(
                        "assistant",
                        f"[Ready to generate] {result.get('summary', '')}",
                    )
                    return await self.generate_scaffolding()
                else:
                    question_text = result.get(
                        "question", "Tell me more about your sales process."
                    )
                    self._append_message("assistant", question_text)

                    return {
                        "question": question_text,
                        "input_type": result.get("input_type", "text"),
                        "options": result.get("options"),
                        "is_final": False,
                        "question_number": answer_count + 1,
                        "total_expected": MAX_QUESTIONS,
                    }

        except Exception as e:
            logger.error(f"Scaffolding agent failed: {e}")
            raise

    async def generate_scaffolding(self) -> dict:
        """Generate course scaffolding from conversation history."""
        messages = self._get_conversation_messages()
        company_context = self._get_company_context()

        # Build the conversation summary
        conversation_text = ""
        for msg in messages:
            if msg["role"] == "user":
                conversation_text += f"Admin: {msg['content']}\n"
            elif msg["role"] == "assistant":
                conversation_text += f"Agent: {msg['content']}\n"

        system_prompt = """You are a sales training curriculum architect. Based on the company context
and the admin's answers, generate a complete course scaffolding as JSON.

The course should be structured as modules, each self-contained. A typical course has 5-10 modules.

Module content types:
- "reading": Text/markdown content blocks for the rep to study
- "inline_quiz": Quiz questions embedded within the lesson flow
- "inline_call": Short AI practice call snippets integrated into the lesson
- Milestone calls: Standalone pass/fail AI call scenarios (set has_milestone_call=true)
- Assessment quizzes: Standalone multi-question quizzes (set has_assessment_quiz=true)

Return ONLY valid JSON matching this exact schema:
{
    "title": "Course title",
    "description": "2-3 sentence course description",
    "modules": [
        {
            "title": "Module title",
            "description": "Module description (2-3 sentences)",
            "content_types": ["reading", "inline_quiz", "inline_call"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }
    ]
}

Guidelines:
- First module should be foundational (company overview, product knowledge)
- Middle modules cover core skills (discovery, objection handling, etc.)
- Later modules cover advanced scenarios and putting it all together
- Include milestone calls for critical skill modules (objection handling, discovery, closing)
- Include assessment quizzes for knowledge-heavy modules (product, competitive)
- Every module should have at least reading + one interactive element"""

        user_prompt = f"""COMPANY CONTEXT:
{company_context}

ADMIN CONVERSATION:
{conversation_text}

Generate the course scaffolding now."""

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
                            {"role": "user", "content": user_prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        "reasoning_effort": "minimal",
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                scaffolding = json.loads(content)

                # Store the scaffolding in the conversation as a special message
                self._append_message(
                    "assistant",
                    f"[SCAFFOLDING]{json.dumps(scaffolding)}",
                )

                return {
                    "scaffolding": scaffolding,
                    "message": f"Generated course '{scaffolding.get('title', '')}' with {len(scaffolding.get('modules', []))} modules.",
                }

        except Exception as e:
            logger.error(f"Scaffolding generation failed: {e}")
            raise

    def get_latest_scaffolding(self) -> Optional[dict]:
        """Extract the latest scaffolding from conversation history."""
        messages = self._get_conversation_messages()

        # Find the last scaffolding message (search from end)
        for msg in reversed(messages):
            if msg.get("role") == "assistant" and msg.get("content", "").startswith(
                "[SCAFFOLDING]"
            ):
                scaffolding_json = msg["content"][len("[SCAFFOLDING]") :]
                return json.loads(scaffolding_json)

        return None
