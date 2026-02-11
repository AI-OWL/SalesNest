"""
Personality Analyzer - LLM-based Big 5 (OCEAN) Trait Extraction

Uses OpenAI or Gemini to analyze lead data and extract Big 5 personality traits.
"""

import asyncio
import json
import logging
from typing import Dict, Optional

import httpx
from pydantic import BaseModel, Field

from app.config import settings

logger = logging.getLogger(__name__)


class Big5Scores(BaseModel):
    """Big 5 personality trait scores (0-100)"""

    openness: float = Field(..., ge=0, le=100, description="Openness to experience")
    conscientiousness: float = Field(
        ..., ge=0, le=100, description="Organization and discipline"
    )
    extraversion: float = Field(
        ..., ge=0, le=100, description="Sociability and assertiveness"
    )
    agreeableness: float = Field(..., ge=0, le=100, description="Trust and kindness")
    neuroticism: float = Field(
        ..., ge=0, le=100, description="Emotional stability (inverse)"
    )


class PersonalityAnalysisResult(BaseModel):
    """Result of personality analysis"""

    big5: Big5Scores
    confidence: float = Field(
        ..., ge=0, le=1, description="Confidence in analysis (0-1)"
    )
    reasoning: Optional[str] = Field(None, description="Explanation of the analysis")
    evidence: Optional[list[str]] = Field(
        default_factory=list, description="Supporting evidence"
    )


class PersonalityAnalyzer:
    """
    Analyzes lead data using LLM APIs to extract Big 5 personality traits.

    Supports OpenAI and Gemini APIs.
    """

    def __init__(self, provider: str = "openai"):
        """
        Initialize analyzer with LLM provider.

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

    async def analyze_lead(
        self,
        lead_data: Dict,
        scouting_report: Optional[Dict] = None,
    ) -> PersonalityAnalysisResult:
        """
        Analyze a lead's personality using Big 5 (OCEAN) model.

        Args:
            lead_data: Lead information (name, company, job_title, etc.)
            scouting_report: Optional scouting report with personality insights

        Returns:
            PersonalityAnalysisResult with Big 5 scores
        """
        # Build context from lead data and scouting report
        context = self._build_context(lead_data, scouting_report)

        # Use OpenAI first; fall back to Gemini on 429 (rate limit) if configured
        if self.provider == "openai":
            try:
                return await self._analyze_with_openai(context)
            except httpx.HTTPStatusError as e:
                if e.response.status_code == 429 and settings.GEMINI_API_KEY:
                    logger.warning(
                        "OpenAI rate limited (429), falling back to Gemini for personality analysis"
                    )
                    return await self._analyze_with_gemini_fallback(context)
                raise
        else:  # gemini
            return await self._analyze_with_gemini(context)

    def _build_context(
        self, lead_data: Dict, scouting_report: Optional[Dict] = None
    ) -> str:
        """Build context string from lead data and scouting report"""
        context_parts = []

        # Lead basic info
        context_parts.append("LEAD INFORMATION:")
        if lead_data.get("full_name"):
            context_parts.append(f"Name: {lead_data['full_name']}")
        if lead_data.get("job_title"):
            context_parts.append(f"Job Title: {lead_data['job_title']}")
        if lead_data.get("company_name"):
            context_parts.append(f"Company: {lead_data['company_name']}")
        if lead_data.get("linkedin_url"):
            context_parts.append(f"LinkedIn: {lead_data['linkedin_url']}")

        # Scouting report insights
        if scouting_report:
            context_parts.append("\nSCOUTING REPORT INSIGHTS:")
            personality = scouting_report.get("personality_profile", {})
            professional = scouting_report.get("professional", {})

            if personality.get("communication_style"):
                context_parts.append(
                    f"Communication Style: {personality['communication_style']}"
                )
            if personality.get("decision_making_style"):
                context_parts.append(
                    f"Decision Making: {personality['decision_making_style']}"
                )
            if personality.get("values"):
                context_parts.append(f"Values: {', '.join(personality['values'][:5])}")
            if personality.get("interests"):
                context_parts.append(
                    f"Interests: {', '.join(personality['interests'][:5])}"
                )

            if professional.get("current_role"):
                context_parts.append(f"Current Role: {professional['current_role']}")

            # FIX: Handle career_history properly (can be list of dicts or list of strings)
            if professional.get("career_history"):
                career_items = professional["career_history"][:3]
                if career_items:
                    # Check if items are dicts (structured) or strings
                    if isinstance(career_items[0], dict):
                        # Extract job titles from dict objects
                        job_titles = []
                        for item in career_items:
                            title = item.get("title", "")
                            company = item.get("company", "")
                            if title:
                                if company:
                                    job_titles.append(f"{title} at {company}")
                                else:
                                    job_titles.append(title)
                        if job_titles:
                            context_parts.append(f"Career: {', '.join(job_titles)}")
                    elif isinstance(career_items[0], str):
                        # Already strings, join directly
                        context_parts.append(f"Career: {', '.join(career_items)}")

            if scouting_report.get("executive_summary"):
                context_parts.append(
                    f"\nSummary: {scouting_report['executive_summary']}"
                )

        return "\n".join(context_parts)

    async def _analyze_with_openai(self, context: str) -> PersonalityAnalysisResult:
        """Analyze personality using OpenAI API"""
        system_prompt = """You are an expert psychologist specializing in Big 5 (OCEAN) personality assessment.

Analyze the provided information about a person and determine their Big 5 personality trait scores (0-100 scale).

BIG 5 TRAITS:
1. Openness (O): Openness to experience, creativity, curiosity, willingness to try new things
   - High (70-100): Creative, curious, values novelty, open to new ideas
   - Low (0-40): Prefers routine, practical, conservative, values tradition

2. Conscientiousness (C): Organization, discipline, dependability, self-control
   - High (70-100): Organized, disciplined, reliable, detail-oriented
   - Low (0-40): Flexible, spontaneous, less structured

3. Extraversion (E): Sociability, assertiveness, emotional expressiveness, energy
   - High (70-100): Outgoing, energetic, assertive, enjoys socializing
   - Low (0-40): Reserved, thoughtful, prefers small groups

4. Agreeableness (A): Trust, altruism, kindness, cooperation
   - High (70-100): Cooperative, trusting, helpful, empathetic
   - Low (0-40): Competitive, skeptical, direct, challenges others

5. Neuroticism (N): Emotional instability, anxiety, moodiness (inverse = emotional stability)
   - High (70-100): More anxious, moody, stress-sensitive
   - Low (0-40): Emotionally stable, calm, confident

Respond with a JSON object containing:
- big5: Object with openness, conscientiousness, extraversion, agreeableness, neuroticism (all 0-100)
- confidence: Your confidence in the analysis (0-1)
- reasoning: Brief explanation of your assessment
- evidence: List of specific evidence from the data that supports your assessment

Be analytical and base scores on actual evidence from the provided information."""

        user_prompt = f"""Analyze this person's Big 5 personality traits:

{context}

Provide your analysis in JSON format."""

        max_retries = 4  # initial attempt + 3 retries
        last_exception = None
        for attempt in range(max_retries):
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
                            "temperature": 0.3,
                        },
                    )
                    response.raise_for_status()
                    data = response.json()
                    content = data["choices"][0]["message"]["content"]
                    result = json.loads(content)

                    return PersonalityAnalysisResult(
                        big5=Big5Scores(**result["big5"]),
                        confidence=result.get("confidence", 0.7),
                        reasoning=result.get("reasoning"),
                        evidence=result.get("evidence", []),
                    )
            except httpx.HTTPStatusError as e:
                last_exception = e
                if e.response.status_code == 429 and attempt < max_retries - 1:
                    retry_after = e.response.headers.get("Retry-After")
                    if retry_after and retry_after.isdigit():
                        wait_s = min(int(retry_after), 60)
                    else:
                        wait_s = min(2**attempt, 32)  # 1s, 2s, 4s
                    logger.warning(
                        "OpenAI rate limited (429), retrying in %ds (attempt %d/%d)",
                        wait_s,
                        attempt + 1,
                        max_retries,
                    )
                    await asyncio.sleep(wait_s)
                    continue
                logger.error("OpenAI personality analysis failed: %s", e)
                raise
            except Exception as e:
                last_exception = e
                logger.error("OpenAI personality analysis failed: %s", e)
                raise
        if last_exception:
            raise last_exception

    async def _analyze_with_gemini(self, context: str) -> PersonalityAnalysisResult:
        """Analyze personality using Gemini API"""
        system_prompt = """You are an expert psychologist specializing in Big 5 (OCEAN) personality assessment.

Analyze the provided information about a person and determine their Big 5 personality trait scores (0-100 scale).

BIG 5 TRAITS:
1. Openness (O): Openness to experience, creativity, curiosity
2. Conscientiousness (C): Organization, discipline, dependability
3. Extraversion (E): Sociability, assertiveness, emotional expressiveness
4. Agreeableness (A): Trust, altruism, kindness, cooperation
5. Neuroticism (N): Emotional instability, anxiety, moodiness (inverse = stability)

Respond with a JSON object containing big5 scores (0-100 each), confidence (0-1), reasoning, and evidence."""

        user_prompt = f"""Analyze this person's Big 5 personality traits:

{context}

Provide your analysis in JSON format."""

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
                            "temperature": 0.3,
                            "maxOutputTokens": 2048,
                            "responseMimeType": "application/json",
                        },
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["candidates"][0]["content"]["parts"][0]["text"]
                result = json.loads(content)

                return PersonalityAnalysisResult(
                    big5=Big5Scores(**result["big5"]),
                    confidence=result.get("confidence", 0.7),
                    reasoning=result.get("reasoning"),
                    evidence=result.get("evidence", []),
                )
        except Exception as e:
            logger.error(f"Gemini personality analysis failed: {e}")
            raise

    async def _analyze_with_gemini_fallback(
        self, context: str
    ) -> PersonalityAnalysisResult:
        """Use Gemini for personality analysis (fallback when OpenAI returns 429). Uses GEMINI_API_KEY from settings."""
        gemini_key = settings.GEMINI_API_KEY
        if not gemini_key:
            raise ValueError(
                "GEMINI_API_KEY not configured; cannot fall back from OpenAI 429"
            )
        system_prompt = """You are an expert psychologist specializing in Big 5 (OCEAN) personality assessment.

Analyze the provided information about a person and determine their Big 5 personality trait scores (0-100 scale).

BIG 5 TRAITS:
1. Openness (O): Openness to experience, creativity, curiosity
2. Conscientiousness (C): Organization, discipline, dependability
3. Extraversion (E): Sociability, assertiveness, emotional expressiveness
4. Agreeableness (A): Trust, altruism, kindness, cooperation
5. Neuroticism (N): Emotional instability, anxiety, moodiness (inverse = stability)

Respond with a JSON object containing big5 scores (0-100 each), confidence (0-1), reasoning, and evidence."""

        user_prompt = f"""Analyze this person's Big 5 personality traits:

{context}

Provide your analysis in JSON format."""

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={gemini_key}"
                response = await client.post(
                    url,
                    json={
                        "contents": [
                            {"parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}
                        ],
                        "generationConfig": {
                            "temperature": 0.3,
                            "maxOutputTokens": 2048,
                            "responseMimeType": "application/json",
                        },
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["candidates"][0]["content"]["parts"][0]["text"]
                result = json.loads(content)
                return PersonalityAnalysisResult(
                    big5=Big5Scores(**result["big5"]),
                    confidence=result.get("confidence", 0.7),
                    reasoning=result.get("reasoning"),
                    evidence=result.get("evidence", []),
                )
        except Exception as e:
            logger.error("Gemini fallback for personality analysis failed: %s", e)
            raise
