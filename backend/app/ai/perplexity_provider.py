"""
Perplexity AI Provider for Web Research
"""

import json
import re
from typing import Any, Dict, Optional

import httpx

from app.ai.prompt_generator import PersonaPromptGenerator
from app.config import settings


class PerplexityProvider:
    """Provider for Perplexity AI API for web research and scraping"""

    PERPLEXITY_URL = "https://api.perplexity.ai/chat/completions"
    MODEL_NAME = "sonar-research"

    def __init__(self, api_key: Optional[str] = None):
        """
        Initialize Perplexity provider

        Args:
            api_key: Perplexity API key. If not provided, uses settings.PERPLEXITY_API_KEY
        """
        self.api_key = api_key or settings.PERPLEXITY_API_KEY
        if not self.api_key:
            raise ValueError("PERPLEXITY_API_KEY is required")

    async def research_person(
        self, name: str, model: str = None, temperature: float = 0.2
    ) -> Dict[str, Any]:
        """
        Research a person using Perplexity AI and return structured persona data

        Args:
            name: Full name of the person to research
            model: Model to use (defaults to sonar-research)
            temperature: Temperature for response generation

        Returns:
            Dict containing the API response

        Raises:
            httpx.HTTPStatusError: If API request fails
            ValueError: If API key is missing
        """
        prompt = PersonaPromptGenerator.generate_research_prompt(name)

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                self.PERPLEXITY_URL,
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model or self.MODEL_NAME,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": temperature,
                },
            )

            resp.raise_for_status()
            return resp.json()

    def extract_persona_json(
        self, response: Dict[str, Any]
    ) -> Optional[Dict[str, Any]]:
        """
        Extract and parse JSON from Perplexity response

        Args:
            response: Raw response from Perplexity API

        Returns:
            Parsed persona JSON dict, or None if extraction fails
        """
        try:
            # Get the content from the response
            content = None
            if "choices" in response and len(response["choices"]) > 0:
                content = response["choices"][0].get("message", {}).get("content", "")

            if not content:
                return None

            # Try to extract JSON from the content
            # First, try to find JSON in code blocks (most common format)
            json_match = re.search(
                r"```(?:json)?\s*(\{.*?\})\s*```", content, re.DOTALL
            )
            if json_match:
                content = json_match.group(1)
            else:
                # If no code block, try to find JSON object directly
                # Look for the outermost JSON object
                json_match = re.search(
                    r"\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}", content, re.DOTALL
                )
                if json_match:
                    content = json_match.group(0)

            # Try to parse the JSON
            persona_data = json.loads(content)
            return persona_data

        except (json.JSONDecodeError, KeyError, AttributeError, ValueError) as e:
            # If parsing fails, return None
            return None
