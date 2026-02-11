"""
Personality Analysis Service

Converts Big Five (OCEAN) personality scores to 16 Personalities MBTI types.
Includes LLM integration for calculating OCEAN scores from professional profiles.
"""

import json
import logging
from typing import Any, Dict, Optional

from openai import OpenAI
from pydantic import BaseModel, Field, field_validator

from app.config import settings

logger = logging.getLogger(__name__)

# ============================================================================
# 16 Personalities Mapping Dictionary
# ============================================================================

PERSONALITY_MAPPING: Dict[str, Dict[str, str]] = {
    # Analysts
    "INTJ": {
        "persona_name": "Architect",
        "category": "Analyst",
        "short_description": "Strategic, imaginative, plan for everything.",
        "sales_strategy": "Focus on long-term ROI and logic.",
    },
    "INTP": {
        "persona_name": "Logician",
        "category": "Analyst",
        "short_description": "Innovative, unquenchable thirst for knowledge.",
        "sales_strategy": "Provide deep technical documentation.",
    },
    "ENTJ": {
        "persona_name": "Commander",
        "category": "Analyst",
        "short_description": "Bold, strong-willed, always find a way.",
        "sales_strategy": "Be concise; focus on efficiency/results.",
    },
    "ENTP": {
        "persona_name": "Debater",
        "category": "Analyst",
        "short_description": "Smart, curious, cannot resist a challenge.",
        "sales_strategy": "Brainstorm together; pitch 'new' ideas.",
    },
    # Diplomats
    "INFJ": {
        "persona_name": "Advocate",
        "category": "Diplomat",
        "short_description": "Quiet, mystical, yet inspiring idealists.",
        "sales_strategy": "Align with their personal values/mission.",
    },
    "INFP": {
        "persona_name": "Mediator",
        "category": "Diplomat",
        "short_description": "Poetic, kind, altruistic, eager to help.",
        "sales_strategy": "Use storytelling and human-centric benefits.",
    },
    "ENFJ": {
        "persona_name": "Protagonist",
        "category": "Diplomat",
        "short_description": "Charismatic, inspiring leaders, mesmerizing.",
        "sales_strategy": "Focus on team growth and social impact.",
    },
    "ENFP": {
        "persona_name": "Campaigner",
        "category": "Diplomat",
        "short_description": "Enthusiastic, creative, free-spirited people.",
        "sales_strategy": "Show possibilities; make it exciting.",
    },
    # Sentinels
    "ISTJ": {
        "persona_name": "Logistician",
        "category": "Sentinel",
        "short_description": "Practical, fact-minded, reliable.",
        "sales_strategy": "Use concrete facts and historical data.",
    },
    "ISFJ": {
        "persona_name": "Defender",
        "category": "Sentinel",
        "short_description": "Dedicated, warm protectors, loyal.",
        "sales_strategy": "Build trust and emphasize security.",
    },
    "ESTJ": {
        "persona_name": "Executive",
        "category": "Sentinel",
        "short_description": "Excellent administrators, managers of people.",
        "sales_strategy": "Provide clear structure and direct answers.",
    },
    "ESFJ": {
        "persona_name": "Consul",
        "category": "Sentinel",
        "short_description": "Social, popular, eager to help.",
        "sales_strategy": "Emphasize community and consensus.",
    },
    # Explorers
    "ISTP": {
        "persona_name": "Virtuoso",
        "category": "Explorer",
        "short_description": "Bold, practical experimenters, masters of tools.",
        "sales_strategy": "Show, don't tell; offer a hands-on demo.",
    },
    "ISFP": {
        "persona_name": "Adventurer",
        "category": "Explorer",
        "short_description": "Flexible, charming artists, ready to explore.",
        "sales_strategy": "Keep it low pressure and visually appealing.",
    },
    "ESTP": {
        "persona_name": "Entrepreneur",
        "category": "Explorer",
        "short_description": "Smart, energetic, live on the edge.",
        "sales_strategy": "Get straight to the point; move fast.",
    },
    "ESFP": {
        "persona_name": "Entertainer",
        "category": "Explorer",
        "short_description": "Spontaneous, energetic, life of the party.",
        "sales_strategy": "Make the experience fun and interactive.",
    },
}

# ============================================================================
# Pydantic Models for Validation
# ============================================================================


class OceanScores(BaseModel):
    """Big Five (OCEAN) personality scores normalized to 0.0-1.0 range."""

    openness: float = Field(ge=0.0, le=1.0, description="Openness to experience")
    conscientiousness: float = Field(ge=0.0, le=1.0, description="Conscientiousness")
    extraversion: float = Field(ge=0.0, le=1.0, description="Extraversion")
    agreeableness: float = Field(ge=0.0, le=1.0, description="Agreeableness")
    neuroticism: float = Field(
        ge=0.0, le=1.0, description="Neuroticism (emotional stability, inverted)"
    )

    @field_validator("*", mode="before")
    @classmethod
    def normalize_score(cls, v):
        """Normalize score from 0-100 scale to 0-1 if needed."""
        if isinstance(v, (int, float)):
            # If score is > 1, assume it's on 0-100 scale and normalize
            if v > 1.0:
                return v / 100.0
            return float(v)
        return v


class PersonalityClassification(BaseModel):
    """16 Personalities classification result."""

    mbti_code: str  # e.g., "ENTJ-A"
    persona_name: str  # e.g., "Commander"
    category: str  # e.g., "Analyst"
    short_description: str
    sales_strategy: str
    confidence: float = Field(
        ge=0.0, le=1.0, description="Confidence in classification"
    )


# ============================================================================
# Conversion Logic
# ============================================================================


def calculate_16_personalities(
    ocean_scores: Dict[str, float], threshold: float = 0.5
) -> PersonalityClassification:
    """
    Convert Big Five (OCEAN) scores to 16 Personalities MBTI type.

    Algorithm:
    - E (Extraversion) vs I (Introversion): Extraversion > threshold = E, else I
    - N (Intuition) vs S (Sensing): Openness > threshold = N, else S
    - F (Feeling) vs T (Thinking): Agreeableness > threshold = F, else T
    - J (Judging) vs P (Perceiving): Conscientiousness > threshold = J, else P
    - Identity: Neuroticism > threshold = "-T" (Turbulent), else "-A" (Assertive)

    Args:
        ocean_scores: Dict with keys 'openness', 'conscientiousness', 'extraversion',
                      'agreeableness', 'neuroticism' (0.0-1.0 scale)
        threshold: Threshold value for binary decisions (default: 0.5)

    Returns:
        PersonalityClassification with MBTI code and persona details

    Raises:
        ValueError: If ocean_scores are missing required keys or invalid
    """
    # Validate and normalize scores
    try:
        validated_scores = OceanScores(**ocean_scores)
    except Exception as e:
        raise ValueError(f"Invalid OCEAN scores: {e}") from e

    # Calculate MBTI dimensions
    # E vs I: Extraversion vs Introversion
    #   E = Extroverted (sociable, outgoing), I = Introverted (reserved, reflective)
    dimension_ei = "E" if validated_scores.extraversion > threshold else "I"

    # N vs S: Intuition vs Sensing
    #   N = Intuitive (trusts instincts, sees possibilities), S = Sensing (trusts facts, practical)
    #   Maps to Openness: High = N (open to new ideas), Low = S (prefers known facts)
    dimension_ns = "N" if validated_scores.openness > threshold else "S"

    # F vs T: Feeling vs Thinking
    #   F = Feeling (decides based on values/emotions), T = Thinking (decides based on logic/analysis)
    #   Maps to Agreeableness: High = F (empathetic, values harmony), Low = T (analytical, objective)
    dimension_ft = "F" if validated_scores.agreeableness > threshold else "T"

    # J vs P: Judging vs Perceiving
    #   J = Judging (prefers decisions ASAP, structured), P = Perceiving (prefers flexibility, adaptable)
    #   Maps to Conscientiousness: High = J (organized, decisive), Low = P (spontaneous, flexible)
    dimension_jp = "J" if validated_scores.conscientiousness > threshold else "P"

    # Construct MBTI code (4 letters)
    mbti_base = f"{dimension_ei}{dimension_ns}{dimension_ft}{dimension_jp}"

    # A vs T: Assertive vs Turbulent
    #   A = Assertive (confident, speaks up, self-assured), T = Turbulent (self-doubting, keeps to self, anxious)
    #   Maps to Neuroticism (emotional stability inverted): High = T (anxious, volatile), Low = A (stable, confident)
    identity = "T" if validated_scores.neuroticism > threshold else "A"
    mbti_code = f"{mbti_base}-{identity}"

    # Look up persona details
    if mbti_base not in PERSONALITY_MAPPING:
        raise ValueError(f"Invalid MBTI code generated: {mbti_base}")

    persona_data = PERSONALITY_MAPPING[mbti_base]

    # Calculate confidence based on how far scores are from threshold
    # Higher distance from threshold = higher confidence
    distances = [
        abs(validated_scores.extraversion - threshold),
        abs(validated_scores.openness - threshold),
        abs(validated_scores.agreeableness - threshold),
        abs(validated_scores.conscientiousness - threshold),
    ]
    confidence = min(1.0, sum(distances) / len(distances) * 2.0)  # Scale to 0-1

    return PersonalityClassification(
        mbti_code=mbti_code,
        persona_name=persona_data["persona_name"],
        category=persona_data["category"],
        short_description=persona_data["short_description"],
        sales_strategy=persona_data["sales_strategy"],
        confidence=confidence,
    )


# ============================================================================
# LLM Integration for OCEAN Scoring
# ============================================================================


OCEAN_ANALYSIS_PROMPT = """Act as a psychometrician specializing in Big Five (OCEAN) personality assessment.

Analyze this professional profile and infer the Big Five personality traits based on:
- Job title and role responsibilities
- Company type and industry context
- Typical behavioral patterns associated with this professional profile

Return a JSON object with the 5 OCEAN scores (0.0 to 1.0 scale):
- openness: Openness to experience (creativity, curiosity, willingness to try new things)
- conscientiousness: Conscientiousness (organization, reliability, self-discipline)
- extraversion: Extraversion (sociability, assertiveness, energy from social interaction)
- agreeableness: Agreeableness (cooperation, trust, empathy, helpfulness)
- neuroticism: Neuroticism (emotional stability inverted - lower = more stable, higher = more anxious/volatile)

Guidelines:
- Sales roles typically score higher in extraversion (0.6-0.9)
- Engineering/technical roles typically score higher in conscientiousness (0.7-0.9) and lower in extraversion (0.3-0.5)
- Management roles typically score higher in extraversion (0.6-0.8) and conscientiousness (0.7-0.9)
- Creative roles typically score higher in openness (0.7-0.9)
- Support/service roles typically score higher in agreeableness (0.7-0.9)

Return ONLY valid JSON, no additional text:
{
  "openness": 0.75,
  "conscientiousness": 0.80,
  "extraversion": 0.90,
  "agreeableness": 0.40,
  "neuroticism": 0.30
}"""


async def analyze_ocean_scores_from_profile(
    job_title: Optional[str],
    company_name: Optional[str] = None,
    linkedin_url: Optional[str] = None,
    api_key: Optional[str] = None,
) -> OceanScores:
    """
    Use LLM to analyze professional profile and return Big Five (OCEAN) scores.

    Args:
        job_title: Job title (required)
        company_name: Company name (optional, helps with context)
        linkedin_url: LinkedIn URL (optional, for future enhancement)
        api_key: OpenAI API key (optional, uses settings if not provided)

    Returns:
        OceanScores with normalized 0.0-1.0 values

    Raises:
        ValueError: If job_title is missing or LLM returns invalid response
        RuntimeError: If LLM API call fails
    """
    if not job_title:
        raise ValueError("job_title is required for personality analysis")

    api_key = api_key or settings.OPENAI_API_KEY
    if not api_key:
        raise RuntimeError("OpenAI API key not configured")

    # Build analysis prompt
    profile_parts = [f"Job Title: {job_title}"]
    if company_name:
        profile_parts.append(f"Company: {company_name}")
    if linkedin_url:
        profile_parts.append(f"LinkedIn: {linkedin_url}")

    profile_text = "\n".join(profile_parts)
    user_prompt = f"Professional Profile:\n{profile_text}\n\nAnalyze this profile and return OCEAN scores as JSON."

    try:
        client = OpenAI(api_key=api_key)

        response = client.chat.completions.create(
            model="gpt-4o-mini",  # Using a cost-effective model
            messages=[
                {"role": "system", "content": OCEAN_ANALYSIS_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.3,  # Lower temperature for more consistent scoring
            response_format={"type": "json_object"},
        )

        # Parse JSON response
        response_content = response.choices[0].message.content
        ocean_data = json.loads(response_content)

        # Validate and return scores
        return OceanScores(**ocean_data)

    except json.JSONDecodeError as e:
        logger.error(
            f"Invalid JSON response from LLM: {response_content if 'response_content' in locals() else 'N/A'}"
        )
        raise ValueError(f"LLM returned invalid JSON: {e}") from e

    except Exception as e:
        logger.error(f"Error calling LLM for OCEAN analysis: {e}", exc_info=True)
        raise RuntimeError(f"Failed to analyze personality profile: {e}") from e


# ============================================================================
# Complete Pipeline Function
# ============================================================================


async def enrich_lead_personality(
    job_title: Optional[str],
    company_name: Optional[str] = None,
    linkedin_url: Optional[str] = None,
    api_key: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Complete pipeline: Analyze profile -> Calculate OCEAN -> Classify to 16 Personalities.

    This is the main entry point for personality enrichment.

    Args:
        job_title: Job title (required)
        company_name: Company name (optional)
        linkedin_url: LinkedIn URL (optional)
        api_key: OpenAI API key (optional)

    Returns:
        Dict[str, Any] containing:
            - ocean_scores: OceanScores object
            - classification: PersonalityClassification object
            - raw_analysis: Raw LLM response (for debugging)

    Raises:
        ValueError: If job_title is missing
        RuntimeError: If analysis fails
    """
    # Step 1: Get OCEAN scores from LLM
    ocean_scores = await analyze_ocean_scores_from_profile(
        job_title=job_title,
        company_name=company_name,
        linkedin_url=linkedin_url,
        api_key=api_key,
    )

    # Step 2: Convert to 16 Personalities
    classification = calculate_16_personalities(ocean_scores.model_dump())

    return {
        "ocean_scores": ocean_scores,
        "classification": classification,
        "raw_analysis": ocean_scores.model_dump(),
    }
