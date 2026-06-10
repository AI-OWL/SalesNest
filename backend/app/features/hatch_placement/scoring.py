"""
Hatch Placement Call Scorer - Scores placement call transcripts against
scenario objectives. Uses temperature=0.3 for scoring consistency.

Follows the pattern from backend/app/features/scoring/engine.py.
"""

import json
import logging
from typing import Dict, List, Tuple

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


class PlacementCallScorer:
    """
    Scores a placement call transcript against scenario objectives
    and maps results to module competencies.
    """

    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    async def score_placement_call(
        self,
        transcript: str,
        scenario: dict,
        modules: List[dict],
    ) -> Tuple[float, Dict[str, bool], Dict[str, float]]:
        """
        Score a placement call transcript.

        Args:
            transcript: The call transcript text.
            scenario: The call scenario config dict with objectives and module_ids.
            modules: List of { "id": str, "title": str } for module mapping.

        Returns:
            Tuple of (overall_score, objectives_met, module_scores).
        """
        objectives = scenario.get("objectives", [])
        module_ids = scenario.get("module_ids", [])
        competency = scenario.get("competency", "general")

        # Build module context for scoring
        module_map = {m["id"]: m["title"] for m in modules}
        module_context = "\n".join(
            f"- {module_map.get(mid, mid)} (ID: {mid})" for mid in module_ids
        )

        objectives_text = "\n".join(f"{i + 1}. {obj}" for i, obj in enumerate(objectives))

        system_prompt = """You are an expert sales performance evaluator.
Score the following sales call transcript against the given objectives.
Be fair but rigorous. Return ONLY valid JSON matching the required schema.
Use a 0.0 to 1.0 scale where:
- 0.0-0.3: Poor / not demonstrated
- 0.3-0.6: Partial / needs improvement
- 0.6-0.8: Good / competent
- 0.8-1.0: Excellent / mastery"""

        user_prompt = f"""Score this placement assessment call.

SCENARIO: {scenario.get('title', 'Sales Call')}
COMPETENCY: {competency}

OBJECTIVES TO EVALUATE:
{objectives_text}

MODULES BEING ASSESSED:
{module_context}

TRANSCRIPT:
{transcript}

Return a JSON object:
{{
    "overall_score": 0.0-1.0,
    "objectives_met": {{
        "Objective text 1": true/false,
        "Objective text 2": true/false
    }},
    "module_scores": {{
        "module-uuid-1": 0.0-1.0,
        "module-uuid-2": 0.0-1.0
    }},
    "reasoning": "Brief explanation of the score"
}}

SCORING RULES:
- overall_score should reflect overall performance (0.0-1.0)
- objectives_met should use the exact objective text as keys
- module_scores should have a score for each module ID listed above
- Be consistent: if objectives are met, the overall score should reflect that
- Consider: rapport building, question quality, listening, objection handling, closing ability"""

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
                        "temperature": 0.3,
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                result = json.loads(content)

                overall_score = float(result.get("overall_score", 0.0))
                objectives_met = result.get("objectives_met", {})
                module_scores = {k: float(v) for k, v in result.get("module_scores", {}).items()}

                return overall_score, objectives_met, module_scores

        except Exception as e:
            logger.error(f"Placement call scoring failed: {e}")
            raise
