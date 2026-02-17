"""
Content Generator - Generates module content (reading, quizzes, call scenarios)
using GPT-5-mini with reasoning_effort: "minimal" for cost-effective bulk generation.

Uses Company DNA for realistic, org-specific content.
Follows stateless pattern with get_db_session() per method.
"""

import asyncio
import json
import logging
from typing import List, Optional
from uuid import UUID

import httpx

from app.config import settings
from app.database import get_db_session
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_modules import HatchModule

from .context_builder import build_company_context

logger = logging.getLogger(__name__)


class ContentGenerator:
    """
    Generates actual content for course modules:
    - Reading blocks (markdown)
    - Inline quiz questions
    - Inline call scenario configs
    - Milestone call configs
    - Assessment quiz configs
    """

    def __init__(self, course_id: UUID, organization_id: UUID):
        self.course_id = course_id
        self.organization_id = organization_id
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    def _get_company_context(self) -> str:
        """Build company context."""
        return build_company_context(self.organization_id)

    async def _generate_module_api_call(
        self, module: HatchModule, company_context: str, semaphore: asyncio.Semaphore
    ) -> tuple:
        """Make the AI API call for a single module (rate-limited by semaphore).
        Returns (module_id, api_result_json)."""
        async with semaphore:
            system_prompt = self._build_module_system_prompt(module, company_context)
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
                            {
                                "role": "user",
                                "content": f"Generate content for the module: {module.title}",
                            },
                        ],
                        "response_format": {"type": "json_object"},
                        "reasoning_effort": "minimal",
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                return (module.id, json.loads(content))

    async def generate_content(self, module_id: Optional[UUID] = None) -> dict:
        """Generate content for all modules or a specific module.
        Returns GenerateContentResponse-shaped dict."""
        from app.features.hatch_courses.service import HatchCourseService

        company_context = self._get_company_context()
        generated_modules = []

        with get_db_session() as db:
            if module_id:
                modules = [db.query(HatchModule).filter(HatchModule.id == module_id).first()]
                if not modules[0]:
                    raise ValueError("Module not found")
            else:
                modules = (
                    db.query(HatchModule)
                    .filter(HatchModule.course_id == self.course_id)
                    .order_by(HatchModule.order_index)
                    .all()
                )

            if len(modules) > 1:
                # Parallel: fetch all API results with rate limit, then write to DB sequentially
                semaphore = asyncio.Semaphore(3)
                api_results = await asyncio.gather(
                    *[
                        self._generate_module_api_call(m, company_context, semaphore)
                        for m in modules
                    ]
                )
                results_map = {mid: result for mid, result in api_results}

                for module in modules:
                    result = results_map.get(module.id)
                    if result:
                        self._write_content_blocks(db, module, result, company_context)
                    module.status = "ready"
            else:
                # Single module: use the existing sequential path
                for module in modules:
                    await self._generate_module_content(db, module, company_context)
                    module.status = "ready"

            db.flush()

            # Serialize the modules for response
            for module in modules:
                db.refresh(module)
                generated_modules.append(HatchCourseService._serialize_module(module))

        return {
            "modules_generated": len(generated_modules),
            "modules": generated_modules,
        }

    def _build_module_system_prompt(self, module: HatchModule, company_context: str) -> str:
        """Build the system prompt for module content generation."""
        return f"""You are a sales training content creator. Generate training content
for a module in a new hire onboarding course.

COMPANY CONTEXT:
{company_context}

MODULE: {module.title}
DESCRIPTION: {module.description or 'No description'}

Generate content as JSON with this schema:
{{
    "reading_blocks": [
        {{"markdown": "## Section Title\\n\\nParagraph text here.\\n\\n### Subsection\\n\\n- Bullet point 1\\n- Bullet point 2\\n\\n**Bold text** for emphasis."}}
    ],
    "inline_quizzes": [
        {{
            "question": "Question text",
            "options": ["A", "B", "C", "D"],
            "correct_index": 0,
            "explanation": "Why this answer is correct"
        }}
    ],
    "inline_calls": [
        {{
            "scenario": "Brief scenario description",
            "persona_config": {{
                "name": "Persona Name",
                "role": "Their Title",
                "disc_type": "D|I|S|C",
                "industry": "Industry",
                "company_type": "Company type",
                "background": "Brief background",
                "objection_patterns": ["Objection 1"]
            }},
            "duration_seconds": 120,
            "objectives": ["Objective 1", "Objective 2"]
        }}
    ]
}}

Guidelines:
- Generate 2-4 reading blocks with real, actionable sales training content
- Generate 2-3 inline quizzes that test comprehension
- Generate 1-2 inline call scenarios relevant to the module topic
- Reading content should be 200-400 words per block
- Quiz questions should have 4 options with clear correct answers
- Call scenarios should be realistic and achievable in 2 minutes
- Use the company's actual product, ICP, and objections in the content
- Make content specific and practical, not generic

IMPORTANT - Reading block markdown formatting:
- Use ## for main section headers
- Use ### for subsection headers
- Use **bold** for key terms and emphasis
- Use bullet lists with - for lists of items
- Use numbered lists with 1. 2. 3. for sequential steps
- Include proper line breaks between sections (\\n\\n)
- Structure content with clear visual hierarchy"""

    def _write_content_blocks(self, db, module: HatchModule, result: dict, company_context: str) -> None:
        """Write parsed AI content blocks to the database (synchronous DB writes)."""
        order = 0

        for reading in result.get("reading_blocks", []):
            order += 1
            block = HatchModuleContentBlock(
                module_id=module.id,
                block_type="reading",
                order_index=order,
                content={"markdown": reading.get("markdown", "")},
            )
            db.add(block)

        for quiz in result.get("inline_quizzes", []):
            order += 1
            block = HatchModuleContentBlock(
                module_id=module.id,
                block_type="inline_quiz",
                order_index=order,
                content={
                    "question": quiz.get("question", ""),
                    "options": quiz.get("options", []),
                    "correct_index": quiz.get("correct_index", 0),
                    "explanation": quiz.get("explanation", ""),
                },
            )
            db.add(block)

        for call in result.get("inline_calls", []):
            order += 1
            block = HatchModuleContentBlock(
                module_id=module.id,
                block_type="inline_call",
                order_index=order,
                content={
                    "scenario": call.get("scenario", ""),
                    "persona_config": call.get("persona_config", {}),
                    "duration_seconds": call.get("duration_seconds", 120),
                    "objectives": call.get("objectives", []),
                },
            )
            db.add(block)

        db.flush()

    async def _generate_module_content(self, db, module: HatchModule, company_context: str) -> None:
        """Generate all content blocks for a single module."""
        system_prompt = self._build_module_system_prompt(module, company_context)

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
                            {
                                "role": "user",
                                "content": f"Generate content for the module: {module.title}",
                            },
                        ],
                        "response_format": {"type": "json_object"},
                        "reasoning_effort": "minimal",
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                result = json.loads(content)

                self._write_content_blocks(db, module, result, company_context)

                # Generate milestone + assessment configs in parallel if both needed
                milestone_task = (
                    self._generate_milestone_config(module, company_context)
                    if module.has_milestone_call
                    else None
                )
                assessment_task = (
                    self._generate_assessment_config(module, company_context)
                    if module.has_assessment_quiz
                    else None
                )

                tasks = [t for t in [milestone_task, assessment_task] if t is not None]
                if tasks:
                    results = await asyncio.gather(*tasks)
                    idx = 0
                    if module.has_milestone_call:
                        module.milestone_call_config = results[idx]
                        idx += 1
                    if module.has_assessment_quiz:
                        module.assessment_quiz_config = results[idx]

                db.flush()

        except Exception as e:
            logger.error(f"Content generation failed for module {module.title}: {e}")
            raise

    async def _generate_milestone_config(self, module: HatchModule, company_context: str) -> dict:
        """Generate milestone call configuration for a module."""
        prompt = f"""Generate a milestone call scenario for a sales training module.

COMPANY CONTEXT:
{company_context}

MODULE: {module.title}
DESCRIPTION: {module.description or ''}

Return JSON:
{{
    "scenario": "Detailed scenario description (2-3 sentences)",
    "persona_config": {{
        "name": "Realistic name",
        "role": "Prospect title",
        "disc_type": "D|I|S|C",
        "industry": "Industry",
        "company_type": "Company type",
        "background": "Brief background",
        "objection_patterns": ["Objection 1", "Objection 2"]
    }},
    "objectives": ["Objective 1", "Objective 2", "Objective 3"],
    "pass_criteria": "Description of what the rep must demonstrate to pass",
    "duration_seconds": 300,
    "max_attempts": 3
}}"""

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
                        "messages": [
                            {
                                "role": "system",
                                "content": "Generate a realistic sales training call scenario. Return ONLY valid JSON.",
                            },
                            {"role": "user", "content": prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        "reasoning_effort": "minimal",
                    },
                )
                response.raise_for_status()
                data = response.json()
                return json.loads(data["choices"][0]["message"]["content"])
        except Exception as e:
            logger.error(f"Milestone config generation failed: {e}")
            return {
                "scenario": f"Practice scenario for {module.title}",
                "persona_config": {
                    "name": "Alex Chen",
                    "role": "VP Sales",
                    "disc_type": "D",
                },
                "objectives": ["Demonstrate key skills from this module"],
                "pass_criteria": "Complete the call addressing the main objectives",
                "duration_seconds": 300,
                "max_attempts": 3,
            }

    async def _generate_assessment_config(self, module: HatchModule, company_context: str) -> dict:
        """Generate assessment quiz configuration for a module."""
        prompt = f"""Generate an assessment quiz for a sales training module.

COMPANY CONTEXT:
{company_context}

MODULE: {module.title}
DESCRIPTION: {module.description or ''}

Return JSON:
{{
    "questions": [
        {{
            "question": "Question text",
            "options": ["A", "B", "C", "D"],
            "correct_index": 0,
            "explanation": "Why this is correct"
        }}
    ],
    "pass_threshold": 0.8,
    "max_attempts": 3
}}

Generate 5-8 questions that test real understanding, not trivia."""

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
                        "messages": [
                            {
                                "role": "system",
                                "content": "Generate assessment quiz questions. Return ONLY valid JSON.",
                            },
                            {"role": "user", "content": prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        "reasoning_effort": "minimal",
                    },
                )
                response.raise_for_status()
                data = response.json()
                return json.loads(data["choices"][0]["message"]["content"])
        except Exception as e:
            logger.error(f"Assessment config generation failed: {e}")
            return {
                "questions": [
                    {
                        "question": f"Placeholder question for {module.title}",
                        "options": [
                            "Option A",
                            "Option B",
                            "Option C",
                            "Option D",
                        ],
                        "correct_index": 0,
                        "explanation": "Placeholder explanation",
                    }
                ],
                "pass_threshold": 0.8,
                "max_attempts": 3,
            }
