"""
Persona Generator - FIXED VERSION with bulletproof objection handling

Key changes:
1. More explicit LLM instructions about objection format
2. Immediate normalization after LLM response
3. Better error handling and logging
"""

import json
import logging
from typing import Any, Dict, List, Optional

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


class PersonaGenerator:
    """
    Generates persona system prompts and attributes using LLM APIs.
    """

    def __init__(self, provider: str = "openai"):
        """Initialize generator with LLM provider."""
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
            raise ValueError(f"Unknown provider: {provider}")

    async def generate_persona_attributes(
        self,
        lead_data: Dict,
        personality_type_16: str,
        big5_traits: Dict,
        scouting_report: Optional[Dict] = None,
        social_context_block: Optional[str] = None,
    ) -> Dict:
        """
        Generate persona attributes using LLM.

        Returns:
            Dict with: background, tone, objection_patterns (list[str]), system_prompt
        """
        context = self._build_context(
            lead_data,
            personality_type_16,
            big5_traits,
            scouting_report,
            social_context_block=social_context_block,
        )

        if self.provider == "openai":
            result = await self._generate_with_openai(context, lead_data, personality_type_16)
        else:
            result = await self._generate_with_gemini(context, lead_data, personality_type_16)

        # CRITICAL: Normalize objections immediately after LLM call
        logger.info("Normalizing objections from LLM response")
        raw_objections = result.get("objection_patterns", [])
        normalized_objections = self._normalize_objections(raw_objections)

        # Replace with normalized version
        result["objection_patterns"] = normalized_objections

        logger.info(
            f"Objections normalized: {len(normalized_objections)} items, all strings: {all(isinstance(x, str) for x in normalized_objections)}"
        )

        return result

    def _build_context(
        self,
        lead_data: Dict,
        personality_type_16: str,
        big5_traits: Dict,
        scouting_report: Optional[Dict] = None,
        social_context_block: Optional[str] = None,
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

        if social_context_block:
            context_parts.append("\n" + social_context_block.strip())

        return "\n".join(context_parts)

    async def _generate_with_openai(
        self, context: str, lead_data: Dict, personality_type_16: str
    ) -> Dict:
        """Generate persona attributes using OpenAI"""
        system_prompt = """You are an expert at creating realistic buyer personas for sales training.

Your task is to create detailed persona profiles with specific formatting requirements.

CRITICAL FORMATTING RULE FOR OBJECTIONS:
- objection_patterns MUST be an array of simple strings
- Each objection should be a SHORT phrase (3-8 words)
- DO NOT use objects, dicts, or nested structures
- CORRECT: ["Price concerns", "Timeline too aggressive", "Need manager approval"]
- INCORRECT: [{"objection": "Price"}, {"type": "price"}]

Return ONLY valid JSON with these exact keys:
- background (string)
- tone (string)  
- objection_patterns (array of strings - NOT objects!)
- system_prompt (string)"""

        user_prompt = f"""Create a detailed persona profile for this lead:

{context}

Generate JSON with exactly these fields:

{{
  "background": "Professional background (2-3 sentences)",
  "tone": "Communication style",
  "objection_patterns": ["Objection 1", "Objection 2", "Objection 3", "Objection 4", "Objection 5"],
  "system_prompt": "Detailed roleplay instructions for {personality_type_16} persona"
}}

CRITICAL: objection_patterns must be an array of 5 simple string phrases, not objects.
Examples of good objections:
- "Price too high for current budget"
- "Need to see more ROI data"
- "Timeline doesn't work this quarter"
- "Want to compare with competitors"
- "Need approval from leadership team"

Make the system_prompt detailed (300-500 words) with personality traits, communication style, decision-making process, and how to handle objections."""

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
                        "temperature": 0.7,
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]

                logger.info(f"OpenAI raw response: {content[:500]}...")

                result = json.loads(content)

                logger.info(f"Parsed result keys: {result.keys()}")
                logger.info(f"objection_patterns type: {type(result.get('objection_patterns'))}")
                logger.info(f"objection_patterns value: {result.get('objection_patterns')}")

                return result

        except Exception as e:
            logger.error(f"OpenAI persona generation failed: {e}")
            import traceback

            traceback.print_exc()
            raise

    async def _generate_with_gemini(
        self, context: str, lead_data: Dict, personality_type_16: str
    ) -> Dict:
        """Generate persona attributes using Gemini"""
        prompt = f"""Create a persona profile for this lead:

{context}

Return JSON with:
- background: Professional background (2-3 sentences)
- tone: Communication style
- objection_patterns: Array of 5 simple string objections (NOT objects!)
- system_prompt: Detailed roleplay instructions

CRITICAL: objection_patterns must be ["string 1", "string 2", ...], not objects!

Example format:
{{
  "background": "...",
  "tone": "...",
  "objection_patterns": ["Price concerns", "Timeline issues", "Need approval", "Competitor comparison", "ROI questions"],
  "system_prompt": "..."
}}"""

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={self.api_key}"

                response = await client.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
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

                logger.info(f"Gemini raw response: {content[:500]}...")

                result = json.loads(content)

                logger.info(f"Parsed result keys: {result.keys()}")
                logger.info(f"objection_patterns type: {type(result.get('objection_patterns'))}")
                logger.info(f"objection_patterns value: {result.get('objection_patterns')}")

                return result

        except Exception as e:
            logger.error(f"Gemini persona generation failed: {e}")
            import traceback

            traceback.print_exc()
            raise

    def _normalize_objections(self, objections: Any) -> List[str]:
        """
        Normalize objections to list[str] - BULLETPROOF version.

        This MUST return list[str] regardless of input format.
        """
        default = [
            "Not the right time",
            "Price too high",
            "Need to think about it",
            "Want to compare options",
            "Need manager approval",
        ]

        # Handle None/empty
        if not objections:
            logger.info("No objections, using defaults")
            return default

        # Handle list
        if isinstance(objections, list):
            if not objections:
                return default

            # Already strings - perfect!
            if all(isinstance(o, str) for o in objections):
                logger.info(f" Objections already strings: {objections}")
                return objections

            # Contains dicts - extract text
            if any(isinstance(o, dict) for o in objections):
                logger.warning(f"⚠️ Objections contain dicts, extracting...")
                extracted = []
                for item in objections:
                    if isinstance(item, dict):
                        # Try all common keys
                        text = (
                            item.get("objection")
                            or item.get("text")
                            or item.get("pattern")
                            or item.get("value")
                            or item.get("description")
                            or item.get("content")
                            or item.get("name")
                            or str(item)[:100]  # Last resort: stringify
                        )
                        if text and isinstance(text, str):
                            extracted.append(text.strip())
                    elif isinstance(item, str):
                        extracted.append(item.strip())
                    else:
                        # Convert any other type
                        str_val = str(item).strip()
                        if str_val and str_val != "None":
                            extracted.append(str_val)

                if extracted:
                    logger.info(f" Extracted {len(extracted)} objections from dicts")
                    return extracted
                else:
                    logger.error(" Could not extract objections from dicts")
                    return default

            # Mixed types - convert all to strings
            logger.warning(f"⚠️ Mixed types in objections, converting...")
            converted = []
            for item in objections:
                if isinstance(item, str) and item.strip():
                    converted.append(item.strip())
                elif item is not None:
                    str_val = str(item).strip()
                    if str_val and str_val != "None":
                        converted.append(str_val)

            return converted if converted else default

        # Handle string
        if isinstance(objections, str):
            logger.warning(f"⚠️ Objections is a string, splitting...")
            import re

            parts = re.split(r"[,;\n|]", objections)
            cleaned = [p.strip() for p in parts if p.strip()]
            return cleaned if cleaned else default

        # Unknown type
        logger.error(f"Unknown objections type: {type(objections)}, using defaults")
        return default
