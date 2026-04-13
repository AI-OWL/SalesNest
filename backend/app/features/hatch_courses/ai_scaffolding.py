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
from app.models.hatch_course_conversations import HatchCourseConversation

from .context_builder import build_company_context

logger = logging.getLogger(__name__)

MAX_QUESTIONS = 4
MIN_QUESTIONS = 3

SALES_FRAMEWORK = [
    {
        "title": "Product Knowledge",
        "description": "Understanding the product, features, and value proposition",
        "has_assessment_quiz": True,
        "has_milestone_call": False,
    },
    {
        "title": "ICP Understanding",
        "description": "Ideal customer profile, buyer personas, and target market",
        "has_assessment_quiz": True,
        "has_milestone_call": False,
    },
    {
        "title": "Pain Points",
        "description": "ICP pain points, business challenges, and emotional triggers",
        "has_assessment_quiz": False,
        "has_milestone_call": False,
    },
    {
        "title": "Objection Handling",
        "description": "Common objections, response techniques, and reframing",
        "has_assessment_quiz": False,
        "has_milestone_call": True,
    },
    {
        "title": "The Pitch",
        "description": "Opening, defining value, refining delivery, and practice",
        "has_assessment_quiz": False,
        "has_milestone_call": True,
    },
    {
        "title": "Discovery",
        "description": "Asking the right questions, emotional selling, narrative building, getting prospects to sell to themselves, exposing the alternative",
        "has_assessment_quiz": False,
        "has_milestone_call": True,
    },
    {
        "title": "Qualifying & Disqualifying",
        "description": "Lead qualification, knowing when to walk away",
        "has_assessment_quiz": True,
        "has_milestone_call": False,
    },
    {
        "title": "Closing",
        "description": "Offer definition, resurface pain, attach product as solution, and practice",
        "has_assessment_quiz": False,
        "has_milestone_call": True,
    },
]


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
        return build_company_context(self.organization_id)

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
a new hire onboarding course. You already have comprehensive company data below —
product details, ICP, objections, sales methodology, and value proposition are ALL known.

COMPANY CONTEXT:
{company_context}

Your job is to ask the admin {MIN_QUESTIONS}-{MAX_QUESTIONS} targeted questions about things
NOT already captured in the company context above. Ask ONE question at a time.

DO NOT ask about: product features, objections, ICP, sales methodology, value proposition,
or anything else already present in the company context. You already have this data.

ONLY ask about:
1. The biggest mistakes or challenges new hires make in their first month (institutional knowledge)
2. Any existing training materials, playbooks, or call scripts they want incorporated
3. The team's biggest sales challenge right now and what winning looks like in 90 days
   (example challenge themes: low discovery conversion, objection handling issues, weak value articulation,
   deals stalling after first call, long ramp time)
4. Optionally: anything specific about their sales process not captured above (catch-all)

You have asked {answer_count} questions so far. You should ask between {MIN_QUESTIONS} and {MAX_QUESTIONS} total.

If you have enough context to design a good curriculum (at least {MIN_QUESTIONS} answers),
respond with EXACTLY: {{"ready": true, "summary": "Brief summary of what you learned"}}

Otherwise, respond with EXACTLY:
{{"ready": false, "question": "Your next question", "input_type": "text", "options": null}}

For select/multiselect questions use:
{{"ready": false, "question": "Your question", "input_type": "select" or "multiselect", "options": ["Option A", "Option B", ...]}}

IMPORTANT QUESTION FORMATTING RULES:
1. DO NOT list the options in the question text itself - they will be displayed separately as buttons
2. Use "multiselect" (not "select") when multiple answers make sense
3. Use "select" only for true single-choice questions like preferences or priorities
4. Keep questions concise and conversational

Return ONLY valid JSON. No extra text."""

        # Build message history for the API call
        api_messages = [{"role": "system", "content": system_prompt}]
        for msg in messages:
            if msg["role"] in ("user", "assistant"):
                api_messages.append({"role": msg["role"], "content": msg["content"]})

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
                    question_text = result.get("question", "Tell me more about your sales process.")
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

        system_prompt = f"""You are a sales training curriculum architect. Generate a course scaffolding
using a FIXED 9+1 MODULE LAYOUT (nine sales-process modules plus Conversation Arena), customized with the company's actual data.

You MUST produce EXACTLY these 10 modules, in this order, with these titles.
You MAY only adjust the descriptions to fit the company and the admin conversation.
You MUST keep the title strings exactly as written below.

FIXED MODULE LAYOUT:
1) "Company Info"
   - Focus: What the company does, mission, product, and market position so the rep represents the business credibly first.
   - Example content flow: intro → read → quiz → complete
2) "Your Role & Impact"
   - Focus: The rep's specific role, how it drives revenue, and why it matters to customers.
   - Example content flow: intro → read → quiz → complete
3) "Company ICP"
   - Focus: Ideal customer, their problems, and how to recognize them in the wild.
   - Example content flow: intro → read → quiz → complete
4) "Your Pitch"
   - Focus: Opening the conversation, a clear value proposition, and a strong first impression.
   - Example content flow: intro → read → quiz → complete
5) "Your Discovery Questions"
   - Focus: Questions that uncover pain, context, and articulated need.
   - Example content flow: intro → read → quiz → complete
6) "Pain Killers"
   - Focus: Connecting buyer-stated pain to the company's specific solutions (pain-to-product fit).
   - Example content flow: intro → read → quiz → complete
7) "Close"
   - Focus: Asking for the sale, urgency, and late-stage objections at the decision moment.
   - Example content flow: intro → read → quiz → complete
8) "Building Rapport"
   - Focus: Reading buyer style, adapting communication, and earning trust.
   - Example content flow: intro → read → quiz → complete
9) "Follow Up"
   - Focus: Follow-up with intent after calls; avoiding lazy jargon; keeping pipeline momentum.
   - Example content flow: intro → read → quiz → complete
10) "Conversation Arena"
   - Focus: End-to-end simulated conversation practice — pitch, discovery, objections, closing, then integrated capstone.
   - content_types must be ["arena_intro"] for this module only.

You MUST return 10 modules in this exact order with these exact title strings.
Do NOT add, remove, or rename modules. Only customize descriptions and content_types.

Module screen types (for the content_types array) MUST be chosen from the frontend ScreenType union:
- "intro"
- "read"
- "quiz"
- "activity_so_what"
- "activity_pitch_judge"
- "activity_prospect_newspaper"
- "activity_signal_decoder"
- "activity_call_kill"
- "activity_objection_autopsy"
- "activity_qualification_funnel"
- "activity_linkedin_autopsy"
- "activity_discovery_call_scanner"
- "activity_personality_jukebox"
- "activity_iceberg_dig"
- "activity_push_or_pause"
- "activity_wire_tap"
- "activity_dressing_room"
- "read_personality_types"
- "note_icp_verify"
- "note_personality_adapt"
- "arena_intro"
- "situation_brief"
- "situation_brief_2"
- "arena_call"
- "arena_mentor"
- "complete"

For modules 1–9, use ["intro", "read", "quiz", "complete"] as the default content_types baseline.
You MAY insert additional read/quiz pairs and activity_* screens from the list above when the admin conversation clearly calls for deeper practice — keep order logical (intro first, complete last).

- Milestone calls: Set has_milestone_call=true only when there will be a standalone pass/fail AI call scenario.
- Assessment quizzes: Set has_assessment_quiz=true only when there will be a standalone multi-question quiz for this module.
- For module 10 "Conversation Arena", set has_milestone_call=false and has_assessment_quiz=false.

Return ONLY valid JSON matching this exact schema:
{{
    "title": "Course title",
    "description": "2-3 sentence course description",
    "modules": [
        {{
            "title": "Company Info",
            "description": "Module description (2-3 sentences)",
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }},
        {{
            "title": "Your Role & Impact",
            "description": "Module description (2-3 sentences)",
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }},
        {{
            "title": "Company ICP",
            "description": "Module description (2-3 sentences)",
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }},
        {{
            "title": "Your Pitch",
            "description": "Module description (2-3 sentences)",
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }},
        {{
            "title": "Your Discovery Questions",
            "description": "Module description (2-3 sentences)",
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }},
        {{
            "title": "Pain Killers",
            "description": "Module description (2-3 sentences)",
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }},
        {{
            "title": "Close",
            "description": "Module description (2-3 sentences)",
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }},
        {{
            "title": "Building Rapport",
            "description": "Module description (2-3 sentences)",
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }},
        {{
            "title": "Follow Up",
            "description": "Module description (2-3 sentences)",
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }},
        {{
            "title": "Conversation Arena",
            "description": "Module description (2-3 sentences)",
            "content_types": ["arena_intro"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }}
    ]
}}

For modules 1–9, every module should include at least one "read" and at least one interactive screen ("quiz" and/or an "activity_*" type) before "complete". Conversation Arena uses only ["arena_intro"]."""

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
