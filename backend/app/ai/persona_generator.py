"""
Persona Generator - LLM-based persona creation from lead data

Generates detailed persona system prompts and attributes based on personality analysis.
"""

import json
import logging
from typing import Dict, Optional

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


class PersonaGenerator:
    """
    Generates persona system prompts and attributes using LLM APIs.

    Creates detailed, realistic personas based on lead data and personality analysis.
    """

    def __init__(self, provider: str = "openai"):
        """
        Initialize generator with LLM provider.

        Args:
            provider: "openai" or "gemini"
        """
        self.provider = provider.lower()
        if self.provider == "openai":
            self.api_key = settings.OPENAI_API_KEY
            if not self.api_key:
                raise ValueError("OPENAI_API_KEY not configured")
        elif self.provider == "gemini":
            self.api_key = settings.GEMINI_API_KEY
            if not self.api_key:
                raise ValueError("GEMINI_API_KEY not configured")
        else:
            raise ValueError(f"Unknown provider: {provider}. Use 'openai' or 'gemini'")

    async def generate_persona_attributes(
        self,
        lead_data: Dict,
        personality_type_16: str,
        big5_traits: Dict,
        scouting_report: Optional[Dict] = None,
    ) -> Dict:
        """
        Generate persona attributes (background, tone, objections, system prompt) using LLM.

        Args:
            lead_data: Lead information
            personality_type_16: 16 personality type code (e.g., "ENTJ-A")
            big5_traits: Big 5 trait scores
            scouting_report: Optional scouting report data

        Returns:
            Dict with persona attributes: background, tone, objection_patterns, system_prompt
        """
        # Build context
        context = self._build_context(lead_data, personality_type_16, big5_traits, scouting_report)

        # Generate with LLM
        if self.provider == "openai":
            return await self._generate_with_openai(context, lead_data, personality_type_16)
        else:  # gemini
            return await self._generate_with_gemini(context, lead_data, personality_type_16)

    def _build_context(
        self,
        lead_data: Dict,
        personality_type_16: str,
        big5_traits: Dict,
        scouting_report: Optional[Dict] = None,
    ) -> str:
        """Build context string for persona generation"""
        context_parts = []

        context_parts.append("LEAD INFORMATION:")
        if lead_data.get("full_name"):
            context_parts.append(f"Name: {lead_data['full_name']}")
        if lead_data.get("job_title"):
            context_parts.append(f"Job Title: {lead_data['job_title']}")
        if lead_data.get("company_name"):
            context_parts.append(f"Company: {lead_data['company_name']}")

        context_parts.append(f"\nPERSONALITY TYPE: {personality_type_16}")
        context_parts.append(f"BIG 5 TRAITS: {json.dumps(big5_traits, indent=2)}")

        if scouting_report:
            context_parts.append("\nSCOUTING REPORT:")
            if scouting_report.get("executive_summary"):
                context_parts.append(f"Summary: {scouting_report['executive_summary']}")
            personality = scouting_report.get("personality_profile", {})
            if personality.get("communication_style"):
                context_parts.append(f"Communication: {personality['communication_style']}")
            if personality.get("values"):
                context_parts.append(f"Values: {', '.join(personality['values'][:5])}")

        return "\n".join(context_parts)

    async def _generate_with_openai(
        self, context: str, lead_data: Dict, personality_type_16: str
    ) -> Dict:
        """Generate persona attributes using OpenAI"""
        system_prompt = """You are an expert at creating realistic buyer personas for sales training.

Based on the provided lead information and personality analysis, create a detailed persona profile that includes:
1. Background: Realistic professional background and context
2. Tone: How they communicate (direct, friendly, analytical, etc.)
3. Objection Patterns: Common objections they would raise (3-5 realistic objections)
4. System Prompt: Detailed roleplay instructions for an AI to act as this persona

Make it realistic, specific, and useful for sales training scenarios."""

        user_prompt = f"""Create a detailed persona profile for this lead:

{context}

Generate a JSON object with:
- background: Detailed professional background (2-3 sentences)
- tone: Communication style description
- objection_patterns: Array of 3-5 realistic objections
- system_prompt: Complete roleplay instructions (detailed, 300-500 words)

The system_prompt should include:
- Their personality traits based on {personality_type_16}
- How they communicate and make decisions
- What motivates them
- How they handle objections
- Realistic conversation style

Be specific and realistic."""

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-4o-mini",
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

                return {
                    "background": result.get("background", ""),
                    "tone": result.get("tone", ""),
                    "objection_patterns": result.get("objection_patterns", []),
                    "system_prompt": result.get("system_prompt", ""),
                }
        except Exception as e:
            logger.error(f"OpenAI persona generation failed: {e}")
            raise

    async def _generate_with_gemini(
        self, context: str, lead_data: Dict, personality_type_16: str
    ) -> Dict:
        """Generate persona attributes using Gemini"""
        system_prompt = """You are an expert at creating realistic buyer personas for sales training.

Generate detailed persona attributes: background, tone, objection_patterns, and system_prompt."""

        user_prompt = f"""Create a detailed persona profile for this lead:

{context}

Generate JSON with: background, tone, objection_patterns (array), system_prompt (detailed roleplay instructions)."""

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={self.api_key}"

                response = await client.post(
                    url,
                    json={
                        "contents": [
                            {"parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}
                        ],
                        "generationConfig": {
                            "temperature": 0.7,
                            "maxOutputTokens": 4096,
                            "responseMimeType": "application/json",
                        },
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["candidates"][0]["content"]["parts"][0]["text"]
                result = json.loads(content)

                return {
                    "background": result.get("background", ""),
                    "tone": result.get("tone", ""),
                    "objection_patterns": result.get("objection_patterns", []),
                    "system_prompt": result.get("system_prompt", ""),
                }
        except Exception as e:
            logger.error(f"Gemini persona generation failed: {e}")
            raise

