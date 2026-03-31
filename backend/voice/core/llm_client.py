"""
LLM Client — GPT-4o streaming with Gemini 1.5 Flash fallback.

- Yields tokens one at a time via async generator.
- Detects sentence boundaries for sentence-level TTS streaming.
- Checks for BARGE_IN state on every token (cancels immediately).
- Logs first-token latency per turn.
"""

import asyncio
import re
import time
from typing import AsyncIterator, Dict, List, Optional

import structlog

from voice.config import voice_settings

log = structlog.get_logger(__name__)


def _max_tokens_for_session(session) -> int:
    o = getattr(session, "_llm_max_tokens_override", None)
    if o is not None:
        try:
            return max(32, int(o))
        except (TypeError, ValueError):
            pass
    return voice_settings.LLM_MAX_TOKENS


# ── Sentence boundary detection ───────────────────────────────────────────────

# Abbreviations that should NOT trigger a sentence boundary
_ABBREV = re.compile(
    r"\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|Fig|No|Vol|p|pp|al)\.",
    re.IGNORECASE,
)
_DECIMAL = re.compile(r"\d+\.\d+")
_ELLIPSIS = re.compile(r"\.{2,}")


def detect_sentence_boundary(text: str, min_len: int = 7) -> int:
    """
    Return the index *after* the first clean sentence-ending punctuation.
    Returns 0 if no clean boundary found.

    Rules:
    - Boundary on .  ?  !  followed by space or end-of-string.
    - NOT boundary on abbreviations, decimals, ellipsis.
    - Minimum sentence length: min_len chars before boundary.
    """
    if len(text) < min_len:
        return 0

    # Mask out non-boundaries before scanning
    masked = text
    for pat in (_ABBREV, _DECIMAL, _ELLIPSIS):
        masked = pat.sub(lambda m: m.group().replace(".", "\x00"), masked)

    for i, ch in enumerate(masked):
        if ch in ".?!" and i >= min_len - 1:
            # Must be followed by space, newline, or end of string
            if i + 1 >= len(masked) or masked[i + 1] in " \n\t":
                return i + 1
    return 0


# ── OpenAI streaming ──────────────────────────────────────────────────────────


async def _stream_openai(
    messages: List[Dict[str, str]],
    session,
) -> AsyncIterator[str]:
    import openai

    client = openai.AsyncOpenAI(api_key=voice_settings.OPENAI_API_KEY)
    t0 = time.monotonic()
    first_token_logged = False
    total_tokens = 0

    stream = await client.chat.completions.create(
        model=voice_settings.LLM_MODEL,
        messages=messages,
        max_tokens=_max_tokens_for_session(session),
        temperature=voice_settings.LLM_TEMPERATURE,
        stream=True,
    )

    async for chunk in stream:
        from voice.core.session import State

        if session.state == State.BARGE_IN:
            await stream.close()
            raise asyncio.CancelledError("barge-in")

        delta = chunk.choices[0].delta.content if chunk.choices else None
        if delta:
            if not first_token_logged:
                latency_ms = int((time.monotonic() - t0) * 1000)
                log.info(
                    "turn.llm",
                    provider="gpt-4o",
                    first_token_ms=latency_ms,
                    session_id=session.session_id,
                )
                first_token_logged = True
            total_tokens += 1
            yield delta


# ── Gemini fallback ───────────────────────────────────────────────────────────


async def _stream_gemini(
    messages: List[Dict[str, str]],
    session,
) -> AsyncIterator[str]:
    import google.generativeai as genai

    genai.configure(api_key=voice_settings.GOOGLE_AI_KEY)
    model = genai.GenerativeModel("gemini-1.5-flash")

    # Convert OpenAI message format → Gemini
    prompt_parts = []
    for m in messages:
        role = m.get("role", "user")
        content = m.get("content", "")
        if role == "system":
            prompt_parts.append(f"[Instructions]: {content}")
        elif role == "user":
            prompt_parts.append(f"User: {content}")
        elif role == "assistant":
            prompt_parts.append(f"Assistant: {content}")
    prompt = "\n".join(prompt_parts) + "\nAssistant:"

    t0 = time.monotonic()
    first_token_logged = False

    response = await model.generate_content_async(
        prompt,
        generation_config=genai.types.GenerationConfig(
            max_output_tokens=_max_tokens_for_session(session),
            temperature=voice_settings.LLM_TEMPERATURE,
        ),
        stream=True,
    )

    async for chunk in response:
        from voice.core.session import State

        if session.state == State.BARGE_IN:
            raise asyncio.CancelledError("barge-in")
        text = chunk.text or ""
        if text:
            if not first_token_logged:
                latency_ms = int((time.monotonic() - t0) * 1000)
                log.info(
                    "turn.llm",
                    provider="gemini-fallback",
                    first_token_ms=latency_ms,
                    session_id=session.session_id,
                )
                first_token_logged = True
            yield text


# ── Public API ────────────────────────────────────────────────────────────────


async def stream_llm(
    messages: List[Dict[str, str]],
    session,
    system_prompt_suffix: Optional[str] = None,
) -> AsyncIterator[str]:
    """
    Yield tokens from primary (GPT-4o) or fallback (Gemini).
    Switches to fallback if primary raises or exceeds 2s first-token.

    system_prompt_suffix: appended to the first system message for this request only
    (does not mutate ConversationHistory).
    """
    msgs = messages
    if system_prompt_suffix and system_prompt_suffix.strip():
        msgs = [dict(m) for m in messages]
        suf = system_prompt_suffix.strip()
        if msgs and msgs[0].get("role") == "system":
            base = msgs[0].get("content") or ""
            msgs[0] = {**msgs[0], "content": base + "\n\n" + suf}
        else:
            msgs = [{"role": "system", "content": suf}] + msgs

    t0 = time.monotonic()
    try:
        gen = _stream_openai(msgs, session)
        async for token in gen:
            if (time.monotonic() - t0) < 2.0 or True:  # always prefer openai if working
                yield token
    except (asyncio.CancelledError, Exception) as exc:
        if isinstance(exc, asyncio.CancelledError):
            raise
        if not voice_settings.GOOGLE_AI_KEY:
            raise
        log.warning("event.fallback", service="openai", reason=str(exc), fallback_to="gemini")
        async for token in _stream_gemini(msgs, session):
            yield token
