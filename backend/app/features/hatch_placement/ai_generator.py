"""
Hatch Placement AI Generator - Generates quiz questions and call scenarios
using OpenAI, following the pattern from hatch_admin/ai_insights.py.
"""

import asyncio
import json
import logging
from typing import Dict, List, Tuple

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


class PlacementAIGenerator:
    """
    Generates placement assessment content: quiz questions tagged to modules
    and call scenarios for voice assessment.
    """

    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    async def generate_quiz_questions(
        self,
        modules: List[Dict],
        company_context: Dict,
        num_questions: int = 15,
    ) -> List[dict]:
        """
        Generate quiz questions tagged to course modules.

        Args:
            modules: List of { "id": str, "title": str, "description": str }
            company_context: Dict with company_name, industry, etc.
            num_questions: Number of questions to generate (default 15).

        Returns:
            List of quiz question dicts.
        """
        module_list = "\n".join(
            f"- Module ID: {m['id']}, Title: {m['title']}, "
            f"Description: {m.get('description', 'N/A')}"
            for m in modules
        )

        company_name = company_context.get("company_name", "the company")
        industry = company_context.get("industry", "general business")

        system_prompt = """You are an expert sales training assessment designer.
Generate multiple-choice quiz questions that test sales knowledge and skills.
Each question must be tagged with the module(s) it assesses.
Return ONLY valid JSON matching the required schema."""

        user_prompt = f"""Create {num_questions} multiple-choice sales assessment questions for a placement test.

COMPANY CONTEXT:
- Company: {company_name}
- Industry: {industry}

COURSE MODULES:
{module_list}

Generate a JSON object with this structure:
{{
    "questions": [
        {{
            "question": "The question text",
            "options": ["Option A", "Option B", "Option C", "Option D"],
            "correct_index": 0,
            "module_ids": ["module-uuid-1"],
            "competency": "discovery|objection_handling|closing|product_knowledge|rapport_building|needs_analysis"
        }}
    ]
}}

RULES:
- Each question should have exactly 4 options
- Tag each question with 1-2 relevant module IDs from the list above
- Cover all modules roughly equally
- Mix difficulty levels (easy, medium, hard)
- Questions should test practical sales knowledge, not trivia
- Make questions specific to the {industry} industry where relevant
- Competency must be one of: discovery, objection_handling, closing, product_knowledge, rapport_building, needs_analysis"""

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
                        "reasoning_effort": "minimal",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        "temperature": 0.7,
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                result = json.loads(content)
                return result.get("questions", [])

        except Exception as e:
            logger.error(f"Quiz question generation failed: {e}")
            raise

    async def generate_call_scenarios(
        self,
        modules: List[Dict],
        company_context: Dict,
    ) -> List[dict]:
        """
        Generate 3 call scenarios for placement voice assessment.

        Args:
            modules: List of { "id": str, "title": str, "description": str }
            company_context: Dict with company_name, industry, etc.

        Returns:
            List of 3 call scenario dicts.
        """
        module_list = "\n".join(
            f"- Module ID: {m['id']}, Title: {m['title']}, "
            f"Description: {m.get('description', 'N/A')}"
            for m in modules
        )

        company_name = company_context.get("company_name", "the company")
        industry = company_context.get("industry", "general business")
        icp = company_context.get("icp_description", "business decision makers")

        system_prompt = """You are an expert sales training designer.
Generate realistic call scenarios for a placement assessment.
Each scenario tests different sales competencies through simulated voice calls.
Return ONLY valid JSON matching the required schema."""

        user_prompt = f"""Create exactly 3 call scenarios for a sales placement assessment.

COMPANY CONTEXT:
- Company: {company_name}
- Industry: {industry}
- Target buyers: {icp}

COURSE MODULES:
{module_list}

Generate a JSON object:
{{
    "scenarios": [
        {{
            "title": "Discovery Call",
            "description": "Brief description of the scenario setup",
            "persona_config": {{
                "name": "Prospect's name",
                "role": "Prospect's job title",
                "company": "Prospect's company name",
                "personality": "Brief personality description",
                "system_prompt": "Detailed system prompt for the AI persona"
            }},
            "objectives": ["Objective 1", "Objective 2", "Objective 3"],
            "module_ids": ["module-uuid-1", "module-uuid-2"],
            "competency": "discovery|objection_handling|closing",
            "duration_seconds": 300
        }}
    ]
}}

REQUIREMENTS:
- Scenario 1: Discovery / needs analysis call
- Scenario 2: Objection handling call
- Scenario 3: Closing / value articulation call
- Each scenario should test 2-4 modules from the course
- Persona system prompts should be detailed (100+ words) describing how the AI should behave
- Make prospects realistic for the {industry} industry
- Each scenario should have 3-5 measurable objectives
- Duration should be 240-360 seconds"""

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
                        "reasoning_effort": "minimal",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        "temperature": 0.7,
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                result = json.loads(content)
                return result.get("scenarios", [])

        except Exception as e:
            logger.error(f"Call scenario generation failed: {e}")
            raise

    async def generate_all(
        self,
        modules: List[Dict],
        company_context: Dict,
        num_questions: int = 15,
    ) -> Tuple[List[dict], List[dict]]:
        """Generate both quiz questions and call scenarios in parallel."""
        questions, scenarios = await asyncio.gather(
            self.generate_quiz_questions(modules, company_context, num_questions),
            self.generate_call_scenarios(modules, company_context),
        )
        return questions, scenarios
