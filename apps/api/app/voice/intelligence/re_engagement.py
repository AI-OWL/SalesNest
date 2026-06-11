"""
Re-engagement — bot-initiated prompts when conversation stalls.
"""

import random

RE_ENGAGE_PROMPTS = [
    "Did that make sense?",
    "Is there anything else you'd like to know?",
    "What do you think about that?",
    "Does that answer your question?",
    "Is there anything I can clarify?",
    "What's on your mind?",
]


def get_re_engage_prompt() -> str:
    return random.choice(RE_ENGAGE_PROMPTS)
