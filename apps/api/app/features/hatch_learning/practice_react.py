"""Live practice coach reaction (wrong / correct) for the rep's current attempt."""

from __future__ import annotations

import json
import logging
import re
import time
from threading import Lock
from typing import Any

from app.features.hatch_ai.llm import openai_chat_json
from app.lib.human_copy import strip_dash_punctuation
from app.prompts.hatch.tutor.render import practice_react_system

logger = logging.getLogger(__name__)

# Tiny JSON completion. Same fast tier as enrichment; do not use a heavy chat model.
PRACTICE_REACT_MODEL = "gpt-4o-mini"
# Frozen at import so every request sends a byte-identical system prefix (OpenAI prompt cache).
PRACTICE_REACT_SYSTEM = practice_react_system()

_CACHE_TTL_S = 20 * 60
_CACHE_MAX = 512
_cache: dict[tuple[str, str, str, int, str], tuple[float, dict[str, str]]] = {}
_cache_lock = Lock()

_CANNED_RE = re.compile(
    r"rethink what that choice signals to the buyer|"
    r"you caught the right signal|"
    r"lock it in and keep going|"
    r"alright\. your turn to practice|"
    r"tap to continue our chat|"
    r"nice catch\.?$",
    re.I,
)


def _clip(text: str, limit: int) -> str:
    t = re.sub(r"\s+", " ", (text or "").strip())
    if len(t) <= limit:
        return t
    return t[:limit].rsplit(" ", 1)[0].rstrip(",;:")


def _normalize_choice(choice: str) -> str:
    return re.sub(r"\s+", " ", (choice or "").strip().lower())


def _cache_key(
    *,
    block_id: str,
    block_type: str,
    outcome: str,
    attempt: int,
    choice: str,
) -> tuple[str, str, str, int, str]:
    return (
        (block_id or "").strip(),
        (block_type or "").strip().lower(),
        outcome,
        attempt,
        _normalize_choice(choice),
    )


def _cache_get(key: tuple[str, str, str, int, str]) -> dict[str, str] | None:
    now = time.monotonic()
    with _cache_lock:
        hit = _cache.get(key)
        if not hit:
            return None
        expires, value = hit
        if expires < now:
            _cache.pop(key, None)
            return None
        return dict(value)


def _cache_set(key: tuple[str, str, str, int, str], value: dict[str, str]) -> None:
    now = time.monotonic()
    with _cache_lock:
        if len(_cache) >= _CACHE_MAX:
            expired = [k for k, (exp, _) in _cache.items() if exp < now]
            for k in expired:
                _cache.pop(k, None)
            if len(_cache) >= _CACHE_MAX:
                oldest = sorted(_cache.items(), key=lambda item: item[1][0])[
                    : max(1, len(_cache) // 4)
                ]
                for k, _ in oldest:
                    _cache.pop(k, None)
        _cache[key] = (now + _CACHE_TTL_S, dict(value))


def _compact_payload(payload: dict[str, Any] | None, limit: int = 1800) -> str:
    if not isinstance(payload, dict):
        return ""
    keep: dict[str, Any] = {}
    for key in (
        "question",
        "prompt",
        "title",
        "instruction",
        "options",
        "items",
        "cards",
        "lines",
        "sentence",
        "blank",
        "categories",
    ):
        if key in payload and payload[key] not in (None, "", []):
            keep[key] = payload[key]
    try:
        raw = json.dumps(keep, ensure_ascii=True, default=str)
    except Exception:
        raw = str(keep)
    return _clip(raw, limit)


def situation_fallback(
    *,
    outcome: str,
    instruction: str,
    attempt: int,
    choice: str,
) -> dict[str, str]:
    task = _clip(instruction, 120) or "this move"
    pick = _clip(choice, 80)
    if outcome == "correct":
        if pick:
            return {
                "reaction": "That's the one.",
                "guide": f"You picked the line that keeps the buyer with you: {pick}. Use that stance on the next call.",
            }
        return {
            "reaction": "You got it.",
            "guide": f"You read {task} the way a strong rep would. Keep that instinct.",
        }
    if attempt >= 3:
        return {
            "reaction": "Still off.",
            "guide": f"Pause. For {task}, ask what the buyer would feel, then choose the line that earns the next sentence.",
        }
    if attempt == 2:
        return {
            "reaction": "Close, not yet.",
            "guide": f"Same miss family. For {task}, drop the safe product talk and pick the buyer move.",
        }
    if pick:
        return {
            "reaction": "Not that.",
            "guide": f"{pick} is the weak default under pressure. Choose the line that names their world, not yours.",
        }
    return {
        "reaction": "Not quite.",
        "guide": f"That choice is a weak default on {task}. Pick the move that would land with the buyer.",
    }


async def react_to_practice(
    *,
    outcome: str,
    attempt: int = 1,
    block_id: str = "",
    block_type: str = "",
    title: str = "",
    instruction: str = "",
    choice: str = "",
    payload: dict[str, Any] | None = None,
    module_title: str = "",
) -> dict[str, str]:
    result = "correct" if (outcome or "").strip().lower() in ("correct", "done") else "wrong"
    att = max(1, min(8, int(attempt or 1)))
    key = _cache_key(
        block_id=block_id,
        block_type=block_type,
        outcome=result,
        attempt=att,
        choice=choice,
    )
    cached = _cache_get(key)
    if cached:
        return cached

    fallback = situation_fallback(
        outcome=result,
        instruction=instruction,
        attempt=att,
        choice=choice,
    )

    user = (
        f"MODULE: {_clip(module_title, 120) or '(this lesson)'}\n"
        f"BLOCK_TYPE: {_clip(block_type, 80)}\n"
        f"SCREEN_TITLE: {_clip(title, 200)}\n"
        f"THIS_SCREEN: {_clip(instruction, 400)}\n"
        f"SCREEN_PAYLOAD: {_compact_payload(payload)}\n"
        f"CHOICE: {_clip(choice, 280) or '(not labeled)'}\n"
        f"OUTCOME: {result}\n"
        f"ATTEMPT: {att}\n"
    )

    try:
        parsed: Any = await openai_chat_json(
            PRACTICE_REACT_SYSTEM,
            user,
            model=PRACTICE_REACT_MODEL,
            temperature=0.55,
            timeout=8.0,
        )
    except Exception as e:
        logger.warning("practice react LLM failed: %s", e)
        return fallback

    reaction = ""
    guide = ""
    if isinstance(parsed, dict):
        if isinstance(parsed.get("reaction"), str):
            reaction = parsed["reaction"].strip()
        if isinstance(parsed.get("guide"), str):
            guide = parsed["guide"].strip()
    reaction = strip_dash_punctuation(reaction)
    guide = strip_dash_punctuation(guide)
    if not reaction or not guide:
        return fallback
    blob = f"{reaction} {guide}"
    if _CANNED_RE.search(blob):
        return fallback
    if len(reaction.split()) > 8:
        reaction = " ".join(reaction.split()[:5])
    out = {"reaction": reaction, "guide": _clip(guide, 280)}
    _cache_set(key, out)
    return out
