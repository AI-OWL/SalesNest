"""
Personality Mapper - Big 5 (OCEAN) to 16 Personalities

Maps Big 5 trait scores to 16 personality types using the 5-dimension system:
- E/I: Extraversion vs Introversion
- S/N: Sensing vs Intuition
- T/F: Thinking vs Feeling
- J/P: Judging vs Perceiving
- A/T: Assertive vs Turbulent
"""

from dataclasses import dataclass
from typing import Optional


@dataclass
class Big5Scores:
    """Big 5 personality trait scores (0-100)"""

    openness: float  # 0-100
    conscientiousness: float  # 0-100
    extraversion: float  # 0-100
    agreeableness: float  # 0-100
    neuroticism: float  # 0-100


def map_big5_to_16_personalities(big5: Big5Scores, threshold: float = 50.0) -> str:
    """
    Map Big 5 scores to 16 personality type code.

    Uses threshold-based mapping:
    - Extraversion: ≥ threshold → E, < threshold → I
    - Openness: ≥ threshold → N (Intuition), < threshold → S (Sensing)
    - Agreeableness: ≥ threshold → F (Feeling), < threshold → T (Thinking)
    - Conscientiousness: ≥ threshold → J (Judging), < threshold → P (Perceiving)
    - Neuroticism: ≥ threshold → T (Turbulent), < threshold → A (Assertive)

    Args:
        big5: Big 5 trait scores
        threshold: Classification threshold (default: 50.0)

    Returns:
        5-letter personality code (e.g., "ENTJ-A", "INFP-T")
    """
    # Validate scores
    for trait, value in [
        ("openness", big5.openness),
        ("conscientiousness", big5.conscientiousness),
        ("extraversion", big5.extraversion),
        ("agreeableness", big5.agreeableness),
        ("neuroticism", big5.neuroticism),
    ]:
        if not 0 <= value <= 100:
            raise ValueError(f"{trait} must be between 0 and 100, got {value}")

    # Map each dimension
    # Extraversion → E/I
    e_i = "E" if big5.extraversion >= threshold else "I"

    # Openness → N/S
    n_s = "N" if big5.openness >= threshold else "S"

    # Agreeableness → F/T
    f_t = "F" if big5.agreeableness >= threshold else "T"

    # Conscientiousness → J/P
    j_p = "J" if big5.conscientiousness >= threshold else "P"

    # Neuroticism → T/A (Turbulent/Assertive)
    # High neuroticism = Turbulent, Low = Assertive
    a_t = "T" if big5.neuroticism >= threshold else "A"

    # Combine to form 16 personality type code
    personality_code = f"{e_i}{n_s}{f_t}{j_p}-{a_t}"

    # Validate result
    valid_codes = [
        "INTJ-A",
        "INTJ-T",
        "INTP-A",
        "INTP-T",
        "ENTJ-A",
        "ENTJ-T",
        "ENTP-A",
        "ENTP-T",
        "INFJ-A",
        "INFJ-T",
        "INFP-A",
        "INFP-T",
        "ENFJ-A",
        "ENFJ-T",
        "ENFP-A",
        "ENFP-T",
        "ISTJ-A",
        "ISTJ-T",
        "ISFJ-A",
        "ISFJ-T",
        "ESTJ-A",
        "ESTJ-T",
        "ESFJ-A",
        "ESFJ-T",
        "ISTP-A",
        "ISTP-T",
        "ISFP-A",
        "ISFP-T",
        "ESTP-A",
        "ESTP-T",
        "ESFP-A",
        "ESFP-T",
    ]

    if personality_code not in valid_codes:
        # This shouldn't happen, but log if it does
        import logging

        logger = logging.getLogger(__name__)
        logger.warning(f"Generated invalid personality code: {personality_code}")

    return personality_code


def get_personality_type_name(code: str) -> str:
    """
    Get human-readable name for personality type.

    Args:
        code: Personality code (e.g., "ENTJ-A", "INFP-T")

    Returns:
        Personality type name
    """
    base_code = code.split("-")[0]  # Remove -A/-T suffix

    type_names = {
        "INTJ": "Architect",
        "INTP": "Logician",
        "ENTJ": "Commander",
        "ENTP": "Debater",
        "INFJ": "Advocate",
        "INFP": "Mediator",
        "ENFJ": "Protagonist",
        "ENFP": "Campaigner",
        "ISTJ": "Logistician",
        "ISFJ": "Defender",
        "ESTJ": "Executive",
        "ESFJ": "Consul",
        "ISTP": "Virtuoso",
        "ISFP": "Adventurer",
        "ESTP": "Entrepreneur",
        "ESFP": "Entertainer",
    }

    return type_names.get(base_code, base_code)


def get_personality_description(code: str) -> str:
    """
    Get description for personality type.

    Args:
        code: Personality code (e.g., "ENTJ-A", "INFP-T")

    Returns:
        Brief description
    """
    base_code = code.split("-")[0]
    modifier = code.split("-")[1] if "-" in code else "A"

    descriptions = {
        "INTJ": "Imaginative and strategic thinkers with a plan for everything",
        "INTP": "Innovative inventors with an unquenchable thirst for knowledge",
        "ENTJ": "Bold, imaginative, and strong-willed leaders",
        "ENTP": "Smart and curious thinkers who cannot resist an intellectual challenge",
        "INFJ": "Creative and insightful, inspired and independent perfectionists",
        "INFP": "Poetic, kind, and altruistic, always eager to help a good cause",
        "ENFJ": "Charismatic and inspiring leaders, able to mesmerize their listeners",
        "ENFP": "Enthusiastic, creative, and sociable free spirits",
        "ISTJ": "Practical and fact-minded, reliable and responsible",
        "ISFJ": "Very dedicated and warm protectors, ready to defend their loved ones",
        "ESTJ": "Excellent administrators, unsurpassed at managing things or people",
        "ESFJ": "Extraordinarily caring, social, and popular people, always eager to help",
        "ISTP": "Bold and practical experimenters, masters of all kinds of tools",
        "ISFP": "Flexible and charming artists, always ready to explore new possibilities",
        "ESTP": "Smart, energetic, and perceptive people who are happy to live on the edge",
        "ESFP": "Spontaneous, energetic, and enthusiastic people who love life",
    }

    base_desc = descriptions.get(base_code, "")
    modifier_desc = "Assertive" if modifier == "A" else "Turbulent"

    return f"{base_desc} ({modifier_desc})"


def get_personality_archetype(code: str) -> str:
    """
    Get archetype/job match for personality type.

    Args:
        code: Personality code (e.g., "ENTJ-A", "INFP-T")

    Returns:
        Archetype name
    """
    base_code = code.split("-")[0]

    archetypes = {
        "ENTJ": "Entrepreneur",
        "ESTJ": "Executive",
        "ENFP": "Entertainer",
        "ESFP": "Performer",
        "INTJ": "Strategist",
        "INTP": "Scientist",
        "INFJ": "Counselor",
        "INFP": "Artist",
        "ENFJ": "Teacher",
        "ESFJ": "Host",
        "ISTJ": "Administrator",
        "ISFJ": "Nurturer",
        "ESTP": "Promoter",
        "ISTP": "Craftsman",
        "ENTP": "Inventor",
        "ISFP": "Composer",
    }

    return archetypes.get(base_code, "General")


def get_persona_cluster(personality_type_16: str) -> str:
    """
    Map 16 personality type to persona cluster.

    Persona Clusters:
    - Strategists: INTJ, ENTJ (Low Agreeableness, High Conscientiousness)
    - Explorers: ENFP, INFP, ENTP, INTP (High Openness, Low Conscientiousness)
    - Supporters: ISFJ, ESFJ, ENFJ, INFJ (High Agreeableness)
    - Doers: ESTP, ISTP, ESFP, ISFP (Low Conscientiousness, action-oriented)

    Args:
        personality_type_16: 16 personality type code (e.g., "ENTJ-A", "INFP-T")

    Returns:
        Persona cluster name: "Strategist", "Explorer", "Supporter", or "Doer"
    """
    base_code = personality_type_16.split("-")[0]  # Remove -A/-T suffix

    # Persona cluster mapping
    persona_clusters = {
        # Strategists: Low Agreeableness, High Conscientiousness
        "INTJ": "Strategist",
        "ENTJ": "Strategist",
        # Explorers: High Openness, Low Conscientiousness
        "ENFP": "Explorer",
        "INFP": "Explorer",
        "ENTP": "Explorer",
        "INTP": "Explorer",
        # Supporters: High Agreeableness
        "ISFJ": "Supporter",
        "ESFJ": "Supporter",
        "ENFJ": "Supporter",
        "INFJ": "Supporter",
        # Doers: Low Conscientiousness, action-oriented
        "ESTP": "Doer",
        "ISTP": "Doer",
        "ESFP": "Doer",
        "ISFP": "Doer",
    }

    cluster = persona_clusters.get(base_code)
    if not cluster:
        # Fallback - should not happen with valid 16 personality types
        import logging
        logger = logging.getLogger(__name__)
        logger.warning(f"Unknown personality type for clustering: {base_code}, defaulting to Explorer")
        return "Explorer"

    return cluster


def get_persona_cluster_description(cluster: str) -> str:
    """
    Get description for a persona cluster.

    Args:
        cluster: Persona cluster name ("Strategist", "Explorer", "Supporter", "Doer")

    Returns:
        Description of the cluster
    """
    descriptions = {
        "Strategist": "Logic-driven, results-focused, authority-oriented. Prefer ROI and data-driven decisions.",
        "Explorer": "Creative, vision-focused, flexible. Value innovation and new possibilities.",
        "Supporter": "Trust-building, community-oriented, values-driven. Value relationships and harmony.",
        "Doer": "Action-oriented, results-focused, practical. Value speed and immediate outcomes.",
    }

    return descriptions.get(cluster, "General personality profile")


def get_persona_cluster(personality_type_16: str) -> str:
    """
    Map 16 personality type to persona cluster.

    Persona Clusters:
    - Strategists: INTJ, ENTJ (Low Agreeableness, High Conscientiousness)
    - Explorers: ENFP, INFP, ENTP, INTP (High Openness, Low Conscientiousness)
    - Supporters: ISFJ, ESFJ, ENFJ, INFJ (High Agreeableness)
    - Doers: ESTP, ISTP, ESFP, ISFP (Low Conscientiousness, action-oriented)

    Args:
        personality_type_16: 16 personality type code (e.g., "ENTJ-A", "INFP-T")

    Returns:
        Persona cluster name: "Strategist", "Explorer", "Supporter", or "Doer"
    """
    base_code = personality_type_16.split("-")[0]

    cluster_mapping = {
        # Strategists: Low Agreeableness, High Conscientiousness
        "INTJ": "Strategist",
        "ENTJ": "Strategist",
        # Explorers: High Openness, Low Conscientiousness
        "ENFP": "Explorer",
        "INFP": "Explorer",
        "ENTP": "Explorer",
        "INTP": "Explorer",
        # Supporters: High Agreeableness
        "ISFJ": "Supporter",
        "ESFJ": "Supporter",
        "ENFJ": "Supporter",
        "INFJ": "Supporter",
        # Doers: Low Conscientiousness, action-oriented
        "ESTP": "Doer",
        "ISTP": "Doer",
        "ESFP": "Doer",
        "ISFP": "Doer",
        # Additional types (High Conscientiousness, Low Agreeableness)
        "ISTJ": "Strategist",  # High C, Low A - fits Strategist pattern
        "ESTJ": "Strategist",  # High C, Low A - fits Strategist pattern
    }

    cluster = cluster_mapping.get(base_code)
    if not cluster:
        # Default to Explorer if unknown
        return "Explorer"

    return cluster


def get_persona_cluster_description(cluster: str) -> str:
    """
    Get description for persona cluster.

    Args:
        cluster: Cluster name ("Strategist", "Explorer", "Supporter", "Doer")

    Returns:
        Cluster description
    """
    descriptions = {
        "Strategist": "Low Agreeableness, High Conscientiousness. Messaging: Logic, ROI, authority",
        "Explorer": "High Openness, Low Conscientiousness. Messaging: Vision, flexibility, creativity",
        "Supporter": "High Agreeableness. Messaging: Trust, community, values",
        "Doer": "Low Conscientiousness, action-oriented. Messaging: Speed, ease, results now",
    }

    return descriptions.get(cluster, "")

