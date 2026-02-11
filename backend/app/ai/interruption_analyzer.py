"""
Interruption Analyzer

Distinguishes between acknowledgment sounds (hmm, ha, uh-huh) and real interruptions
(questions, statements) to prevent the bot from stopping for non-interruptions.

This enables natural conversation flow where users can acknowledge without breaking
the AI's response.
"""

import re
from typing import Literal

# Comprehensive list of acknowledgment patterns
# These are words/phrases that indicate the user is listening, not interrupting
ACKNOWLEDGMENT_PATTERNS = [
    # Simple sounds (including common spellings)
    r"^hmm+\s*$",
    r"^hm+\s*$",
    r"^hum+\s*$",
    r"^humm+\s*$",
    r"^ha\s*$",
    r"^ah\s*$",
    r"^uh\s*$",
    r"^um+\s*$",
    r"^oh\s*$",
    r"^mm\s*$",
    r"^mhm\s*$",
    # Common acknowledgments
    r"^(uh-?huh|uh huh)\s*$",
    r"^(mhm|mm-?hmm|mmm)\s*$",
    r"^(yeah|yep|yup)\s*$",
    r"^(okay|ok|k)\s*$",
    r"^(right|right right)\s*$",
    r"^(sure|sure sure)\s*$",
    r"^(got it|gotcha)\s*$",
    r"^(i see|i see i see)\s*$",
    r"^(makes sense|that makes sense)\s*$",
    r"^(understood|i understand)\s*$",
    r"^(alright|all right)\s*$",
    r"^(cool|cool cool)\s*$",
    r"^(nice|nice nice)\s*$",
    # Short confirmations
    r"^(yep|yup|yeah)\s+(yep|yup|yeah)\s*$",
    r"^(okay|ok)\s+(okay|ok)\s*$",
    r"^(right|sure)\s+(right|sure)\s*$",
    # Very short phrases (1-3 words) that are just acknowledgments
    r"^(yeah\s+)?(that's|that is)\s+(right|true|good|cool)\s*$",
    r"^(i|i'm)\s+(with|following)\s+(you|ya)\s*$",
    r"^(keep|go)\s+(going|on)\s*$",
    r"^(tell|keep)\s+(me|telling)\s+(more|us)\s*$",
]

# Patterns that indicate a REAL interruption (question, statement, objection)
INTERRUPTION_PATTERNS = [
    # Questions (interrupting to ask something)
    r"\b(what|when|where|who|why|how|which|can|could|would|should|will|do|does|did|is|are|was|were)\s+",
    r"\?",
    r"^(but|however|wait|hold on|actually|well|so|but wait)\s+",
    # Statements that are clearly not acknowledgments
    r"^(i|i'm|i've|i'll|we|we're|we've|we'll|they|they're|it|it's)\s+",
    r"^(that|this|those|these)\s+(is|are|was|were|will|would)\s+",
    r"^(i|we|they)\s+(think|believe|feel|know|want|need|have|don't|can't|won't)\s+",
    # Objections or pushback
    r"\b(no|not|don't|won't|can't|shouldn't|wouldn't|isn't|aren't|wasn't|weren't)\s+",
    r"\b(expensive|cost|price|budget|too much|afford|cheaper|discount)\s+",
    r"\b(problem|issue|concern|worried|confused|don't understand|not sure)\s+",
    # Longer phrases (more than 3-4 words usually indicates real speech)
    r"^.{20,}",  # 20+ characters likely means a real statement
]

# Compile regex patterns for performance
ACKNOWLEDGMENT_REGEXES = [
    re.compile(pattern, re.IGNORECASE) for pattern in ACKNOWLEDGMENT_PATTERNS
]
INTERRUPTION_REGEXES = [
    re.compile(pattern, re.IGNORECASE) for pattern in INTERRUPTION_PATTERNS
]


def is_acknowledgment(text: str) -> bool:
    """
    Determine if user input is an acknowledgment (should NOT interrupt AI).

    Args:
        text: User's transcribed text (may be partial/streaming)

    Returns:
        True if this is an acknowledgment (don't interrupt), False if it's a real interruption
    """
    if not text or not text.strip():
        return True  # Empty/silence is not an interruption

    text = text.strip().lower()

    # Very short text (1-2 words) is likely acknowledgment
    word_count = len(text.split())
    if word_count <= 2:
        # Check against acknowledgment patterns
        for pattern in ACKNOWLEDGMENT_REGEXES:
            if pattern.match(text):
                return True

    # Check for clear interruption patterns (these override acknowledgment)
    for pattern in INTERRUPTION_REGEXES:
        if pattern.search(text):
            return False  # This is a real interruption

    # If it's very short (1-3 words) and doesn't match interruption patterns,
    # treat as acknowledgment
    if word_count <= 3:
        # Double-check: if it contains question words or is clearly a statement, it's an interruption
        if any(
            word in text
            for word in ["what", "when", "where", "who", "why", "how", "but", "wait"]
        ):
            return False
        # Otherwise, likely acknowledgment
        return True

    # Longer text (4+ words) is almost certainly a real interruption
    return False


def analyze_interruption_intent(
    text: str, min_confidence_chars: int = 10
) -> tuple[Literal["acknowledgment", "interruption", "uncertain"], float]:
    """
    Analyze user input to determine interruption intent with confidence.

    Args:
        text: User's transcribed text
        min_confidence_chars: Minimum characters needed for high confidence

    Returns:
        Tuple of (intent_type, confidence 0.0-1.0)
    """
    if not text or not text.strip():
        return ("acknowledgment", 0.5)  # Silence is ambiguous

    text = text.strip()
    text_lower = text.lower()
    char_count = len(text)
    word_count = len(text.split())

    # High confidence: clear acknowledgment patterns
    for pattern in ACKNOWLEDGMENT_REGEXES:
        if pattern.match(text_lower):
            return ("acknowledgment", 0.95)

    # High confidence: clear interruption patterns
    for pattern in INTERRUPTION_REGEXES:
        if pattern.search(text_lower):
            return ("interruption", 0.95)

    # Medium confidence: length-based heuristics
    if word_count <= 2 and char_count <= 15:
        # Very short, likely acknowledgment
        return ("acknowledgment", 0.7)
    elif word_count >= 4 or char_count >= 30:
        # Longer text, likely real interruption
        return ("interruption", 0.8)
    elif word_count == 3:
        # 3 words: check for question words or statement structure
        if any(
            word in text_lower
            for word in [
                "what",
                "when",
                "where",
                "who",
                "why",
                "how",
                "but",
                "wait",
                "i",
                "we",
            ]
        ):
            return ("interruption", 0.75)
        else:
            return ("acknowledgment", 0.65)

    # Low confidence: need more text
    if char_count < min_confidence_chars:
        return ("uncertain", 0.4)

    # Default: uncertain
    return ("uncertain", 0.5)


def should_interrupt_ai(text: str, min_chars_for_decision: int = 8) -> bool:
    """
    Main decision function: should we interrupt the AI based on user input?

    This is the primary function used by the barge-in logic.

    Args:
        text: User's transcribed text (may be partial)
        min_chars_for_decision: Minimum characters before making a decision

    Returns:
        True if we should interrupt AI (real interruption), False if we should continue (acknowledgment)
    """
    if not text or len(text.strip()) < min_chars_for_decision:
        # Too short to decide - wait for more text (don't interrupt yet)
        return False

    # Use the analyzer to get intent
    intent, confidence = analyze_interruption_intent(text)

    if intent == "interruption":
        return True  # Definitely interrupt
    elif intent == "acknowledgment":
        return False  # Definitely don't interrupt
    else:  # uncertain
        # If uncertain but text is getting longer, lean toward interruption
        if len(text.strip()) >= 20:
            return True  # Long enough that it's probably a real statement
        return False  # Too short/uncertain, don't interrupt


# Example usage and test cases
if __name__ == "__main__":
    test_cases = [
        ("hmm", False),  # Should NOT interrupt
        ("ha", False),
        ("uh-huh", False),
        ("yeah", False),
        ("okay", False),
        ("right", False),
        ("got it", False),
        ("makes sense", False),
        ("what is that", True),  # Should interrupt
        ("but wait", True),
        ("i don't understand", True),
        ("that's expensive", True),
        ("can you explain", True),
        (
            "hmm, but what about",
            True,
        ),  # Starts with acknowledgment but becomes question
        ("yeah yeah", False),  # Repetitive acknowledgment
        ("okay okay", False),
    ]

    print("Testing interruption analyzer:")
    for text, expected_interrupt in test_cases:
        result = should_interrupt_ai(text)
        status = "✓" if result == expected_interrupt else "✗"
        print(
            f"{status} '{text}' -> interrupt={result} (expected {expected_interrupt})"
        )
