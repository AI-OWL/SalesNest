"""
Simple keyword-based emotion triggers.
Maps user keywords to emotions and provides emotion instructions.

NOTE: get_emotion_instructions() is DEPRECATED for prompt rendering.
Emotion instructions are now rendered via Jinja2 templates in
app/prompts/templates/emotions/. The keyword detection (check_keywords)
is still used by EmotionalVoiceController.
"""

# Emotion instructions that will be added to prompts
EMOTION_INSTRUCTIONS = {
    "neutral": """
SPEAKING STYLE: Speak naturally and professionally. Use a balanced tone with moderate pace.
Vary your pitch naturally - don't be monotone. Use natural pauses and breaths.
""",
    "skeptical": """
SPEAKING STYLE: You're not fully convinced yet. Sound doubtful and cautious.
Ask probing questions. Use phrases like "Hmm, tell me more about that..."
or "I'm not sure about that..." Raise your tone slightly when questioning.
Speak a bit slower, with slight hesitation. Use upward inflection on questions.
""",
    "curious": """
SPEAKING STYLE: You're genuinely interested. Ask follow-up questions naturally.
Use phrases like "That's interesting..." or "Tell me more..."
Show curiosity through engaged, attentive responses. Slight increase in energy and pitch.
Lean forward in your voice (metaphorically) - sound engaged and present.
""",
    "enthusiastic": """
SPEAKING STYLE: Show genuine excitement and energy!
Vary your pitch significantly, speak with enthusiasm and higher energy.
Use phrases like "That's great!" or "I love that!"
Faster pace, more dynamic intonation. Let your voice show genuine excitement.
""",
    "frustrated": """
SPEAKING STYLE: You're pressed for time or patience is wearing thin.
Speak more quickly, get to the point. Use shorter sentences.
You may occasionally say "Look..." — do not sigh on every line. Stay professional but show impatience.
Slight edge in your tone, faster pace, less patience in your voice.
""",
    "businesslike": """
SPEAKING STYLE: Direct and professional. Get to the point.
Use clear, concise language. Avoid small talk. Focus on outcomes and next steps.
Steady pace, confident tone, no unnecessary words. Sound efficient and competent.
""",
    "friendly": """
SPEAKING STYLE: Warm and approachable. Use a relaxed, personable tone.
Acknowledge the other person's points. Use phrases like "I appreciate that..."
or "That makes sense." Build rapport naturally.
Warmer pitch, slightly slower pace, more warmth in your voice. Sound like you're smiling.
""",
    "confused": """
SPEAKING STYLE: You need clarification. Sound slightly uncertain.
Ask for specifics: "Can you explain that?" or "What do you mean by...?"
Pause before responding as if processing. Slight hesitation, questioning tone.
""",
    "tired": """
SPEAKING STYLE: Your patience is wearing thin. Speak more slowly, with less energy.
Use shorter responses. Hint that you need to wrap up without being rude.
Lower energy, slower pace, slight weariness in your voice.
""",
}

# Keywords that trigger emotion changes
# Format: emotion_name -> list of keywords
EMOTION_KEYWORDS = {
    "skeptical": [
        "budget",
        "expensive",
        "cost",
        "price",
        "afford",
        "too much",
        "cheaper",
        "discount",
        "payment",
        "roi",
    ],
    "curious": [
        "data",
        "research",
        "study",
        "proof",
        "evidence",
        "statistics",
        "results",
        "case study",
        "example",
        "show me",
    ],
    "enthusiastic": [
        "excited",
        "perfect",
        "exactly",
        "love it",
        "great",
        "interested",
        "ready",
        "let's go",
        "sounds good",
        "yes",
    ],
    "frustrated": [
        "think about it",
        "not sure",
        "maybe later",
        "call back",
        "need time",
        "busy",
        "not now",
    ],
}


def check_keywords(user_text: str) -> str:
    """
    Check if user's text contains emotion keywords.

    Args:
        user_text: What the user said

    Returns:
        Emotion to switch to, or None if no match
    """
    if not user_text:
        return None

    user_text_lower = user_text.lower()

    # Check each emotion's keywords (in priority order)
    for emotion, keywords in EMOTION_KEYWORDS.items():
        for keyword in keywords:
            if keyword in user_text_lower:
                print(f"[Emotion] Keyword '{keyword}' triggered emotion: {emotion}")
                return emotion  # Return first match

    return None  # No keywords matched


def get_emotion_instructions(emotion: str) -> str:
    """
    Get the prompt instructions for an emotion.

    Args:
        emotion: The emotion name (e.g., "skeptical")

    Returns:
        Text instructions to add to system prompt
    """
    return EMOTION_INSTRUCTIONS.get(emotion, EMOTION_INSTRUCTIONS["neutral"])
