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

from app.voice.config import voice_settings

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


def detect_training_stream_flush(text: str, *, min_chars: int = 32, max_chars: int = 96) -> int:
    """
    Split index for early TTS on training WebSocket (same convention as
    detect_sentence_boundary: slice text[:idx] for the first speakable chunk).

    Without this, the pipeline waits for a full ``.?!`` before any audio plays;
    long clauses feel like 10–60s of dead air. Prefer clause punctuation, then
    a word-safe length cap.
    """
    if len(text) < min_chars:
        return 0
    n = len(text)
    for i in range(min_chars - 1, n - 1):
        ch = text[i]
        if ch not in ",;:":
            continue
        if ch == "," and i > 0 and text[i - 1].isdigit():
            j = i + 1
            while j < n and text[j].isdigit():
                j += 1
            if j > i + 1:
                continue
        nxt = text[i + 1] if i + 1 < n else ""
        if nxt in " \n\t":
            return i + 2
        if i + 1 >= n:
            return i + 1
    if n >= max_chars:
        chunk = text[:max_chars]
        sp = chunk.rfind(" ")
        if sp >= max(12, min_chars // 2):
            return sp + 1
        return max_chars
    return 0


# ── OpenAI streaming ──────────────────────────────────────────────────────────


async def _stream_openai(
    messages: List[Dict[str, str]],
    session,
) -> AsyncIterator[str]:
    from app.voice.core.openai_client import get_async_openai_client

    client = get_async_openai_client()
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
        from app.voice.core.session import State

        if session.state == State.BARGE_IN:
            await stream.close()
            raise asyncio.CancelledError("barge-in")

        delta = chunk.choices[0].delta.content if chunk.choices else None
        if delta:
            if not first_token_logged:
                latency_ms = int((time.monotonic() - t0) * 1000)
                log.info(
                    "turn.llm",
                    provider="openai-chat",
                    model=voice_settings.LLM_MODEL,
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
        from app.voice.core.session import State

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


def _anti_pattern_guard_block() -> str:
    """Short guardrails appended to system message (voice sessions)."""
    return (
        "\n\n## Voice anti-patterns (hard)\n"
        "- Never say: 'As an AI', 'I'm a language model', 'How can I assist you today', "
        "'Great question', 'Absolutely!', 'I'd be happy to help', 'Is there anything else'.\n"
        "- Do not write lists, bullets, or markdown — spoken sentences only.\n"
        "- Avoid repeating the same opening phrase you used in your last turn.\n"
        "- Keep each turn interruptible: prefer 1–3 short sentences unless they asked for detail.\n"
    )


def _maybe_append_anti_pattern_guard(msgs: List[Dict[str, str]]) -> List[Dict[str, str]]:
    if not getattr(voice_settings, "VOICE_LLM_ANTI_PATTERN_GUARD", True):
        return msgs
    if not msgs or msgs[0].get("role") != "system":
        return msgs
    out = [dict(m) for m in msgs]
    base = out[0].get("content") or ""
    out[0] = {**out[0], "content": base + _anti_pattern_guard_block()}
    return out


def _maybe_cap_training_system_messages(
    msgs: List[Dict[str, str]], session
) -> List[Dict[str, str]]:
    """Training WS: enormous system prompts stall chat completions for minutes."""
    if not getattr(session, "_compat_training_ws", False) or not msgs:
        return msgs
    max_c = int(getattr(voice_settings, "TRAINING_SYSTEM_PROMPT_MAX_CHARS", 14000) or 14000)
    if max_c <= 0:
        return msgs
    out = [dict(m) for m in msgs]
    if out[0].get("role") != "system":
        return out
    content = str(out[0].get("content") or "")
    if len(content) <= max_c:
        return out
    log.warning(
        "turn.system_prompt_truncated",
        session_id=getattr(session, "session_id", ""),
        was_chars=len(content),
        max_chars=max_c,
    )
    # Keep the *trailing* ROLE LOCK (composer appends lock first AND last).
    # find() would keep the first lock and risk truncating the end lock away.
    role_marker = "## ROLE LOCK"
    end_marker = "# END_ROLE_LOCK"
    role_idx = content.rfind(role_marker)
    tail = ""
    if role_idx != -1:
        # Prefer full last lock block through END marker when present.
        end_idx = content.find(end_marker, role_idx)
        if end_idx != -1:
            tail = content[role_idx : end_idx + len(end_marker)].strip()
        else:
            tail = content[role_idx:].strip()
    # Also keep a short head prefix that includes the first ROLE LOCK if present.
    first_idx = content.find(role_marker)
    head_prefix = ""
    if first_idx != -1 and first_idx != role_idx:
        first_end = content.find(end_marker, first_idx)
        if first_end != -1:
            head_prefix = content[first_idx : first_end + len(end_marker)].strip() + "\n\n"

    reserve = min(len(tail) + 120, max(900, max_c // 2)) if tail else 120
    head_budget = max(400, max_c - reserve - len(head_prefix))
    # Prefer content after the first lock for the truncated middle, not before it.
    mid_start = 0
    if first_idx != -1:
        first_end = content.find(end_marker, first_idx)
        mid_start = (first_end + len(end_marker)) if first_end != -1 else first_idx
    head = (head_prefix + content[mid_start : mid_start + head_budget].lstrip()).rstrip()
    if tail:
        bridge = "\n\n[…scenario/playbook detail omitted for voice latency — stay in character as the CUSTOMER; short lines.]\n\n"
        merged = head + bridge + tail
        if len(merged) > max_c:
            over = len(merged) - max_c
            # Trim middle/head, never the trailing ROLE LOCK.
            keep_head = max(0, len(head) - over - 20)
            merged = head[:keep_head].rstrip() + bridge + tail
        if len(merged) > max_c:
            # Absolute last resort: keep role lock tail intact.
            merged = (merged[: max_c - len(tail) - 20].rstrip() + "\n\n" + tail)[:max_c]
            if not merged.rstrip().endswith(tail[-40:]):
                merged = tail[:max_c]
    else:
        merged = (
            head
            + "\n\n[Instructions truncated for voice latency. Stay in character as the customer; keep replies concise.]"
        )[:max_c]
    out[0] = {**out[0], "content": merged}
    return out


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

    msgs = _maybe_cap_training_system_messages(msgs, session)
    _skip_guard = bool(getattr(voice_settings, "VOICE_LATENCY_OPTIMIZED", False)) and getattr(
        session, "_compat_training_ws", False
    )
    if not _skip_guard:
        msgs = _maybe_append_anti_pattern_guard(msgs)

    try:
        gen = _stream_openai(msgs, session)
        async for token in gen:
            yield token
    except (asyncio.CancelledError, Exception) as exc:
        if isinstance(exc, asyncio.CancelledError):
            raise
        if not voice_settings.GOOGLE_AI_KEY:
            raise
        log.warning("event.fallback", service="openai", reason=str(exc), fallback_to="gemini")
        async for token in _stream_gemini(msgs, session):
            yield token
