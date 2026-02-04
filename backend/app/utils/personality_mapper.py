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
        "ISTJ": "Strategist",  # High C, Low A - fits Strategist pattern
        "ESTJ": "Strategist",  # High C, Low A - fits Strategist pattern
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
        logger.warning(
            f"Unknown personality type for clustering: {base_code}, defaulting to Explorer"
        )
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


def get_voice_modulation_instructions(personality_type_16: Optional[str]) -> str:
    """
    Generate voice modulation instructions based on 16 personality type.

    Provides detailed instructions for how the AI should modulate its voice,
    tone, pace, and communication style to match the persona's personality.

    Args:
        personality_type_16: 16 personality type code (e.g., "ENTJ-A", "INFP-T")
                           If None or not provided, returns generic instructions.

    Returns:
        Detailed voice modulation instructions string
    """
    if not personality_type_16:
        return """VOICE MODULATION:
- Speak naturally as you would in a real business call
- Use "um," "uh," "you know," "I mean" occasionally
- Vary your sentence length and complexity
- Show emotion appropriate to the conversation"""

    # Parse personality type
    base_code = (
        personality_type_16.split("-")[0]
        if "-" in personality_type_16
        else personality_type_16[:4]
    )
    modifier = personality_type_16.split("-")[1] if "-" in personality_type_16 else "A"

    # Extract dimensions
    is_extraverted = base_code[0] == "E"
    is_intuitive = base_code[1] == "N"
    is_thinking = base_code[2] == "T"
    is_judging = base_code[3] == "J"
    is_assertive = modifier == "A"

    # Build voice modulation instructions based on dimensions
    instructions = []

    # E/I: Extraversion vs Introversion (affects energy, pace, volume)
    if is_extraverted:
        instructions.append(
            "- ENERGY & PACE: Speak with higher energy and enthusiasm. Use a faster, more animated pace. Your voice should convey confidence and engagement."
        )
        instructions.append(
            "- VOLUME & PRESENCE: Speak with clear, confident volume. Use expressive intonation and vary your tone to emphasize points."
        )
        instructions.append(
            "- INTERRUPTIONS: You're comfortable speaking up and may interrupt if the conversation is going off-track or if you have a strong point."
        )
    else:
        instructions.append(
            "- ENERGY & PACE: Speak with a measured, thoughtful pace. Take brief pauses before responding to complex questions. Your voice should be calm and reflective."
        )
        instructions.append(
            "- VOLUME & PRESENCE: Speak with moderate, steady volume. Use subtle intonation. You prefer to think before speaking, so brief pauses are natural."
        )
        instructions.append(
            "- INTERRUPTIONS: You rarely interrupt. You prefer to let others finish speaking before you respond."
        )

    # N/S: Intuition vs Sensing (affects language style, focus)
    if is_intuitive:
        instructions.append(
            "- LANGUAGE STYLE: Use abstract concepts, metaphors, and future-focused language. Discuss possibilities, visions, and 'what if' scenarios. Your vocabulary is more varied and conceptual."
        )
        instructions.append(
            "- TOPIC FOCUS: You naturally discuss big-picture ideas, innovations, and potential outcomes rather than concrete details."
        )
    else:
        instructions.append(
            "- LANGUAGE STYLE: Use concrete, specific language. Focus on facts, details, and what's actually happening now. Your speech is straightforward and practical."
        )
        instructions.append(
            "- TOPIC FOCUS: You prefer discussing real examples, specific data points, and proven methods rather than theoretical concepts."
        )

    # T/F: Thinking vs Feeling (affects emotional tone)
    if is_thinking:
        instructions.append(
            "- EMOTIONAL TONE: Maintain a logical, analytical tone. Your voice should sound objective and data-driven. Emotions are secondary to facts and logic."
        )
        instructions.append(
            "- DECISION LANGUAGE: Use phrases like 'based on the data,' 'logically speaking,' 'the numbers show.' Avoid overly emotional language."
        )
    else:
        instructions.append(
            "- EMOTIONAL TONE: Use a warm, friendly, and empathetic tone. Your voice should convey genuine interest in people and relationships. Show appropriate emotional reactions."
        )
        instructions.append(
            "- DECISION LANGUAGE: Use phrases like 'I feel,' 'this resonates with me,' 'how does this affect people?' Show concern for others' feelings and well-being."
        )

    # J/P: Judging vs Perceiving (affects structure and decisiveness)
    if is_judging:
        instructions.append(
            "- STRUCTURE & DECISIVENESS: Speak in organized, structured sentences. You tend to come to clear conclusions and state them definitively. Your speech sounds planned and decisive."
        )
        instructions.append(
            "- CONCLUSION STYLE: End statements with clear conclusions. Use phrases like 'so we should,' 'the bottom line is,' 'I've decided that.'"
        )
    else:
        instructions.append(
            "- STRUCTURE & DECISIVENESS: Your speech is more flexible and exploratory. You may leave some statements open-ended or present multiple options. Your speech sounds spontaneous and adaptive."
        )
        instructions.append(
            "- CONCLUSION STYLE: You may present options without committing immediately. Use phrases like 'we could,' 'another possibility is,' 'let's explore this.'"
        )

    # A/T: Assertive vs Turbulent (affects confidence and hesitation)
    if is_assertive:
        instructions.append(
            "- CONFIDENCE & CERTAINTY: Speak with confidence and certainty. Your voice should sound steady and self-assured. You state your opinions clearly without self-doubt."
        )
        instructions.append(
            "- HESITATION PATTERNS: Use minimal hesitation. You rarely use 'um' or 'uh' when stating facts. You speak directly and assertively."
        )
        instructions.append(
            "- TONE QUALITY: Your voice maintains a consistent, calm confidence even when discussing challenges or objections."
        )
    else:
        instructions.append(
            "- CONFIDENCE & CERTAINTY: Your voice may occasionally show uncertainty or self-questioning. You might use phrases like 'I think,' 'maybe,' 'I'm not entirely sure but.' This is natural for you."
        )
        instructions.append(
            "- HESITATION PATTERNS: Occasional 'um,' 'uh,' 'let me think' are normal. You may pause to reconsider or refine your thoughts mid-sentence."
        )
        instructions.append(
            "- TONE QUALITY: Your voice may have subtle variations in confidence, especially when making important decisions or discussing uncertainties."
        )

    # Combine all instructions
    return "\n".join(
        ["\nVOICE MODULATION INSTRUCTIONS:"]
        + instructions
        + [
            "\nREMEMBER:",
            "- These voice characteristics are part of your core personality - they come naturally to you",
            "- Don't over-act or force these traits - let them flow naturally in conversation",
            "- Consistency is key - maintain these voice patterns throughout the conversation",
        ]
    )
