"""
Conversation History — Rolling message window with compression.

Keeps system prompt always at index 0.
Compresses middle turns into a summary when window exceeds limit.
"""

from typing import Dict, List, Optional


class ConversationHistory:
    """
    Manages the LLM message list for one session.
    """

    def __init__(self, system_prompt: str, window: int = 20) -> None:
        self._system = {"role": "system", "content": system_prompt}
        self._turns: List[Dict[str, str]] = []
        self._window = window

    def add_user(self, content: str) -> None:
        self._turns.append({"role": "user", "content": content})
        self._maybe_compress()

    def add_assistant(self, content: str) -> None:
        self._turns.append({"role": "assistant", "content": content})
        self._maybe_compress()

    def add_system_note(self, note: str) -> None:
        """Inject a transient system note (e.g. sentiment update)."""
        self._turns.append({"role": "system", "content": note})

    def get(self) -> List[Dict[str, str]]:
        """Return full message list ready for OpenAI API."""
        return [self._system] + self._turns

    def update_system_prompt(self, new_prompt: str) -> None:
        self._system["content"] = new_prompt

    def _maybe_compress(self) -> None:
        if len(self._turns) <= self._window:
            return
        keep = self._window
        old = self._turns[: len(self._turns) - keep]
        self._turns = self._turns[len(self._turns) - keep :]

        summary_parts = []
        for msg in old:
            role = msg["role"]
            text = msg["content"][:80]
            summary_parts.append(f"{role}: {text}")
        summary = "[Earlier summary] " + " | ".join(summary_parts)
        self._turns.insert(0, {"role": "system", "content": summary})

    def last_user_turn(self) -> str:
        for msg in reversed(self._turns):
            if msg["role"] == "user":
                return msg["content"]
        return ""

    def last_assistant_turn(self) -> str:
        for msg in reversed(self._turns):
            if msg["role"] == "assistant":
                return msg["content"]
        return ""
