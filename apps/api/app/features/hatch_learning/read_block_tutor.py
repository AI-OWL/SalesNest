"""In-lesson Tutor Q&A for Hatch lesson blocks (distinct from post-call Mentor).

Two answer paths, same scope discipline:
1) static — rephrase / teach from the current screen's LESSON_BLOCK
2) generated — only when the screen under-covers a still in-module question;
   uses openai_chat_json (same Hatch AI helper as lesson assist) and must pass
   scope_guard (guard_assessment_llm_fields / is_text_in_module_scope).
"""

from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass
from threading import Lock
from typing import Any, Literal

from app.features.hatch_ai.llm import openai_chat_json
from app.prompts.hatch.tutor.render import tutor_chat_generation, tutor_chat_system

logger = logging.getLogger(__name__)

AnswerSource = Literal["static", "generated"]
Coverage = Literal["fully_covered", "needs_generation", "out_of_scope"]
RequestType = Literal[
    "DIRECT_FACTUAL",
    "WHY_OR_HOW",
    "CONFUSION",
    "DIFFERENT_EXAMPLE",
    "FOLLOW_UP_SAME_TOPIC",
]

# Prompts live in apps/api/app/prompts/hatch/tutor/ — frozen at import so the
# system prefix is byte-identical across calls (OpenAI automatic prompt cache).
TUTOR_CHAT_MODEL = "gpt-4o-mini"
TUTOR_SYSTEM = tutor_chat_system()
GENERATION_SYSTEM = tutor_chat_generation()

_GEN_CACHE_TTL_S = 20 * 60
_GEN_CACHE_MAX = 512
_gen_cache: dict[tuple[str, str, str], tuple[float, str]] = {}
_gen_cache_lock = Lock()


def _normalize_question(question: str) -> str:
    return re.sub(r"\s+", " ", (question or "").strip().lower())


def _gen_cache_key(
    *,
    block_id: str,
    question: str,
    request_type: str,
) -> tuple[str, str, str] | None:
    bid = (block_id or "").strip()
    q = _normalize_question(question)
    rt = (request_type or "").strip()
    if not bid or not q:
        return None
    return (bid, q, rt)


def _gen_cache_get(key: tuple[str, str, str]) -> str | None:
    now = time.monotonic()
    with _gen_cache_lock:
        hit = _gen_cache.get(key)
        if not hit:
            return None
        expires, value = hit
        if expires < now:
            _gen_cache.pop(key, None)
            return None
        return value


def _gen_cache_set(key: tuple[str, str, str], value: str) -> None:
    now = time.monotonic()
    with _gen_cache_lock:
        if len(_gen_cache) >= _GEN_CACHE_MAX:
            expired = [k for k, (exp, _) in _gen_cache.items() if exp < now]
            for k in expired:
                _gen_cache.pop(k, None)
            if len(_gen_cache) >= _GEN_CACHE_MAX:
                oldest = sorted(_gen_cache.items(), key=lambda item: item[1][0])[
                    : max(1, len(_gen_cache) // 4)
                ]
                for k, _ in oldest:
                    _gen_cache.pop(k, None)
        _gen_cache[key] = (now + _GEN_CACHE_TTL_S, value)


def _looks_like_different_example_ask(question: str) -> bool:
    q = (question or "").strip().lower()
    if not q:
        return False
    needles = (
        "another example",
        "different example",
        "other example",
        "new example",
        "give me an example",
        "give another",
        "one more example",
        "more examples",
        "another one",
        "different one",
    )
    return any(n in q for n in needles)


@dataclass
class TutorChatResult:
    answer: str
    answer_source: AnswerSource
    request_type: str | None = None
    coverage: Coverage | None = None


def _as_record(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _as_list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _str(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def _clip_lines(lines: list[str] | None, *, limit: int) -> list[str]:
    out: list[str] = []
    for ln in lines or []:
        if not isinstance(ln, str):
            continue
        t = ln.strip()
        if t:
            out.append(t[:500])
        if len(out) >= limit:
            break
    return out


def _collect_examples_from_content(content: Any) -> list[str]:
    """Pull distinct example/scenario labels from raw block JSON."""
    raw = _as_record(content)
    for key in ("payload", "content", "screen", "lesson", "data"):
        nested = _as_record(raw.get(key))
        if nested and (
            nested.get("moments")
            or nested.get("good_example")
            or nested.get("cards")
            or nested.get("blocks")
        ):
            raw = nested
            break

    labels: list[str] = []

    def add(label: str, text: str) -> None:
        t = text.strip()
        if not t:
            return
        short = t if len(t) <= 80 else f"{t[:77]}..."
        labels.append(f"{label}: {short}")

    for keys, label in (
        (("good_example", "goodExample", "good_examples", "goodExamples"), "Say this"),
        (("bad_example", "badExample", "bad_examples", "badExamples"), "Not this"),
    ):
        for key in keys:
            if key not in raw:
                continue
            value = raw[key]
            if isinstance(value, str) and value.strip():
                add(label, value)
            elif isinstance(value, list):
                for item in value:
                    if isinstance(item, str) and item.strip():
                        add(label, item)
                    else:
                        row = _as_record(item)
                        t = (
                            _str(row.get("dialogue"))
                            or _str(row.get("body"))
                            or _str(row.get("text"))
                            or _str(row.get("content"))
                        )
                        if t:
                            add(label, t)
            else:
                row = _as_record(value)
                t = (
                    _str(row.get("dialogue"))
                    or _str(row.get("body"))
                    or _str(row.get("text"))
                    or _str(row.get("content"))
                )
                if t:
                    add(label, t)
            break

    for m in _as_list(raw.get("moments")):
        row = _as_record(m)
        kind = _str(row.get("kind")) or "point"
        text = _str(row.get("text"))
        if not text:
            continue
        if kind == "quote":
            add(_str(row.get("label")) or "Say this", text)
        elif kind == "avoid":
            add(_str(row.get("label")) or "Not this", text)

    for block in _as_list(raw.get("blocks")):
        row = _as_record(block)
        if _str(row.get("type")) != "example_pair":
            continue
        good = _str(row.get("good"))
        bad = _str(row.get("bad"))
        if good:
            add("Say this", good)
        if bad:
            add("Not this", bad)

    for card in _as_list(raw.get("cards")):
        row = _as_record(card)
        good = _str(row.get("good_response")) or _str(row.get("goodResponse"))
        bad = _str(row.get("bad_response")) or _str(row.get("badResponse"))
        if good:
            add("Say this", good)
        if bad:
            add("Not this", bad)

    seen: set[str] = set()
    unique: list[str] = []
    for lab in labels:
        key = re.sub(r"\s+", " ", lab.lower())
        if key in seen:
            continue
        seen.add(key)
        unique.append(lab)
    return unique


def build_tutor_screen_metadata(
    *,
    block_title: str,
    block_text: str,
    content: Any = None,
) -> dict[str, Any]:
    examples = _collect_examples_from_content(content) if content is not None else []
    if not examples:
        for line in (block_text or "").splitlines():
            s = line.strip()
            if s.lower().startswith("say this:") or s.lower().startswith("not this:"):
                examples.append(s if len(s) <= 100 else f"{s[:97]}...")

    body = (block_text or "").strip()
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", body) if s.strip()]
    return {
        "screen_title": (block_title or "").strip() or "Untitled screen",
        "example_count": len(examples),
        "example_labels": examples[:8],
        "has_contrast_pair": any(e.lower().startswith("say this:") for e in examples)
        and any(e.lower().startswith("not this:") for e in examples),
        "approx_body_sentences": min(len(sentences), 40),
        "has_readable_body": bool(body) and body != "(This lesson block has no readable text yet.)",
    }


def build_module_content_digest(
    blocks: list[Any],
    *,
    max_chars: int = 9000,
) -> str:
    """Narrow module-scoped digest (this module's blocks only — not full course)."""
    from app.features.hatch_learning.read_block_flatten import flatten_read_block_content

    parts: list[str] = []
    used = 0
    for block in blocks:
        title = _str(getattr(block, "title", None)) or "Untitled"
        bt = _str(getattr(block, "block_type", None)) or "block"
        content = getattr(block, "content", None)
        try:
            _, body = flatten_read_block_content(
                block_type=bt,
                block_title=title,
                content=content,
            )
        except Exception:
            body = ""
        chunk = f"## {title} ({bt})\n{(body or '').strip()}"
        if not chunk.strip():
            continue
        if used + len(chunk) > max_chars:
            remain = max_chars - used
            if remain > 200:
                parts.append(chunk[:remain] + "…")
            break
        parts.append(chunk)
        used += len(chunk) + 2
    return "\n\n".join(parts).strip()


def _format_screen_metadata(meta: dict[str, Any]) -> str:
    labels = meta.get("example_labels") or []
    label_lines = "\n".join(f"  - {lab}" for lab in labels) if labels else "  (none)"
    return (
        "SCREEN_METADATA (authoritative for labeled on-screen examples):\n"
        f"- screen_title: {meta.get('screen_title')}\n"
        f"- example_count: {meta.get('example_count')}\n"
        f"- has_contrast_pair: {meta.get('has_contrast_pair')}\n"
        f"- has_readable_body: {meta.get('has_readable_body')}\n"
        f"- approx_body_sentences: {meta.get('approx_body_sentences')}\n"
        f"- example_labels:\n{label_lines}\n"
    )


def _format_prior_chat(turns: list[dict[str, Any]] | None) -> str:
    if not turns:
        return ""
    lines: list[str] = []
    for turn in turns[-6:]:
        if not isinstance(turn, dict):
            continue
        role = str(turn.get("role") or "").strip().lower()
        text = str(turn.get("text") or "").strip()
        if not text:
            continue
        label = "Learner" if role in ("user", "learner", "student") else "You"
        lines.append(f"- {label}: {text[:500]}")
    if not lines:
        return ""
    return (
        "PRIOR_CHAT (use for FOLLOW_UP_SAME_TOPIC / avoid repeating prior wording):\n"
        + "\n".join(lines)
        + "\n"
    )


def _normalize_request_type(raw: Any) -> RequestType | None:
    if not isinstance(raw, str):
        return None
    key = raw.strip().upper().replace(" ", "_")
    allowed: set[str] = {
        "DIRECT_FACTUAL",
        "WHY_OR_HOW",
        "CONFUSION",
        "DIFFERENT_EXAMPLE",
        "FOLLOW_UP_SAME_TOPIC",
    }
    return key if key in allowed else None  # type: ignore[return-value]


def _normalize_coverage(raw: Any) -> Coverage | None:
    if not isinstance(raw, str):
        return None
    key = raw.strip().lower().replace(" ", "_")
    if key in ("fully_covered", "covered", "static"):
        return "fully_covered"
    if key in ("needs_generation", "under_covered", "generate", "partial"):
        return "needs_generation"
    if key in ("out_of_scope", "refuse", "unsupported"):
        return "out_of_scope"
    return None


def warn_tutor_answer_source(
    *,
    answer_source: AnswerSource,
    request_type: str | None,
    coverage: Coverage | None,
    preview: str,
) -> None:
    """Lint/flag for static vs generated tutor replies (debug / analytics)."""
    logger.info(
        "[tutor-chat] answer_source=%s request_type=%s coverage=%s preview=%r",
        answer_source,
        request_type or "?",
        coverage or "?",
        (preview or "")[:80],
    )


def _guard_generated_tutor_answer(
    *,
    module_title: str,
    candidate: str,
    fallback: str,
) -> str:
    """
    Same scope discipline as assessment LLM fields.
    Reject out-of-module drift via guard_assessment_llm_fields + is_text_in_module_scope.
    """
    from hatch.module_assessment.scope_guard import (
        guard_assessment_llm_fields,
        is_text_in_module_scope,
    )

    cleaned = (candidate or "").strip()
    fb = (fallback or "").strip() or (
        "That goes a bit beyond this module. Stay with what this screen covers for now."
    )
    if not cleaned:
        return fb

    guarded = guard_assessment_llm_fields(
        module_title,
        candidate_brief=cleaned,
        fallback_brief=fb,
    )
    out = str(guarded.get("scenarioBrief") or fb).strip()
    if out and not is_text_in_module_scope(out, module_title):
        logger.info(
            "[tutor-chat] generated answer failed is_text_in_module_scope for %r",
            module_title,
        )
        return fb
    # If guard swapped to fallback because candidate was out of scope / bot-framed
    if cleaned and out == fb and not is_text_in_module_scope(cleaned, module_title):
        logger.info(
            "[tutor-chat] generated answer rejected by guard_assessment_llm_fields for %r",
            module_title,
        )
    return out or fb


def _should_attempt_generation(
    *,
    request_type: RequestType | None,
    coverage: Coverage | None,
    meta: dict[str, Any],
    question: str,
    module_title: str,
) -> bool:
    """Conservative trigger — never generate for clear out-of-scope asks."""
    from hatch.module_assessment.scope_guard import is_text_in_module_scope

    if coverage == "out_of_scope":
        return False
    # Question itself drifts into other modules' skill language → refuse path only
    if question.strip() and not is_text_in_module_scope(question, module_title):
        return False

    if request_type == "DIFFERENT_EXAMPLE" or _looks_like_different_example_ask(question):
        # User wants a fresh example — generate under module scope (do not refuse).
        return True

    if request_type == "CONFUSION":
        # Confusion stays on static rephrase
        return False

    if coverage == "needs_generation" and request_type in (
        "FOLLOW_UP_SAME_TOPIC",
        "DIRECT_FACTUAL",
        "WHY_OR_HOW",
    ):
        return True

    return False


async def _generate_scoped_tutor_answer(
    *,
    block_id: str,
    module_title: str,
    block_title: str,
    block_text: str,
    question: str,
    company_context: str,
    module_content_digest: str,
    skill_scope: str,
    request_type: str | None,
    prior_chat_block: str,
    fallback: str,
) -> str | None:
    """
    Fresh generation via the same openai_chat_json helper used by lesson Hatch assist.
    Narrow inputs: Company Information + this module's content only.
    Cached on (block_id, normalized question, request_type) so similar asks on
    the same screen reuse a recent in-scope reply.
    """
    if not (module_content_digest or "").strip() and not (company_context or "").strip():
        return None

    cache_key = _gen_cache_key(
        block_id=block_id,
        question=question,
        request_type=request_type or "",
    )
    if cache_key:
        cached = _gen_cache_get(cache_key)
        if cached:
            return cached

    user = f"""MODULE: {module_title}
MODULE_SKILL_SCOPE: {skill_scope or "(see module title)"}
CURRENT_SCREEN: {block_title}
REQUEST_TYPE: {request_type or "FOLLOW_UP_SAME_TOPIC"}

COMPANY_CONTEXT (Company Information — facts only):
{(company_context or "").strip()[:6000] or "(none)"}

MODULE_CONTENT (this module only — not the full course):
{(module_content_digest or "").strip()[:9000] or "(none)"}

CURRENT_SCREEN_TEXT (for orientation; you may go slightly beyond it if MODULE_CONTENT supports it):
{(block_text or "").strip()[:4000]}

{prior_chat_block}
Learner question: {question.strip()}

Write a short spoken teacher reply (2–5 sentences, under ~90 words) that answers
the learner using only COMPANY_CONTEXT + MODULE_CONTENT within MODULE_SKILL_SCOPE.
If REQUEST_TYPE is DIFFERENT_EXAMPLE: include one NEW spoken example that is not
a copy of the CURRENT_SCREEN_TEXT lines, then briefly say why it works.
If you cannot stay in scope, return {{"answer": "", "in_scope": false}}.

Return JSON:
{{"answer": "<spoken reply>", "in_scope": true}}"""

    try:
        parsed = await openai_chat_json(
            GENERATION_SYSTEM,
            user,
            model=TUTOR_CHAT_MODEL,
            temperature=0.35,
            timeout=12.0,
        )
    except Exception as e:
        logger.warning("[tutor-chat] scoped generation failed: %s", e)
        return None

    if not isinstance(parsed, dict):
        return None
    if parsed.get("in_scope") is False:
        return None
    ans = parsed.get("answer")
    if not isinstance(ans, str) or not ans.strip():
        return None

    guarded = _guard_generated_tutor_answer(
        module_title=module_title,
        candidate=ans.strip(),
        fallback=fallback,
    )
    if guarded.strip() == fallback.strip():
        # Guard rejected the generation
        return None
    out = guarded.strip()
    if cache_key:
        _gen_cache_set(cache_key, out)
    return out


async def run_read_block_tutor_turn(
    *,
    api_key: str,
    company_context: str,
    module_title: str,
    block_title: str,
    block_text: str,
    question: str,
    block_id: str = "",
    recent_coach_lines: list[str] | None = None,
    prior_chat: list[dict[str, Any]] | None = None,
    content: Any = None,
    module_content_digest: str = "",
) -> TutorChatResult:
    """
    Static screen pass, then optional scoped generation when under-covered
    but still inside MODULE_SKILL_SCOPE.
    """
    from hatch.module_assessment.scope_guard import is_text_in_module_scope, skill_scope_for_title

    meta = build_tutor_screen_metadata(
        block_title=block_title,
        block_text=block_text,
        content=content,
    )
    skill_scope = skill_scope_for_title(module_title)
    if not skill_scope:
        try:
            from hatch.module_assessment.scope_guard import MODULE_SKILL_SCOPE

            skill_scope = MODULE_SKILL_SCOPE.get(module_title, "")
        except Exception:
            skill_scope = ""

    recent = _clip_lines(recent_coach_lines, limit=4)
    recent_block = ""
    if recent:
        recent_block = (
            "COACH_LINES_ALREADY_SPOKEN (already heard on this screen):\n"
            + "\n".join(f"- {ln}" for ln in recent)
            + "\n\n"
        )

    prior_block = _format_prior_chat(prior_chat)
    q = (question or "").strip()

    # Hard out-of-scope on the question itself → refuse, never generate
    if q and not is_text_in_module_scope(q, module_title):
        refuse = (
            f"That question steps outside what this module covers"
            f"{f' ({skill_scope})' if skill_scope else ''}. "
            "Ask me about what is on this screen, and I will walk you through it."
        )
        warn_tutor_answer_source(
            answer_source="static",
            request_type="DIRECT_FACTUAL",
            coverage="out_of_scope",
            preview=refuse,
        )
        return TutorChatResult(
            answer=refuse,
            answer_source="static",
            request_type="DIRECT_FACTUAL",
            coverage="out_of_scope",
        )

    user_content = (
        f"Module: {module_title}\n"
        f"MODULE_SKILL_SCOPE: {skill_scope or '(unknown — stay tight to LESSON_BLOCK)'}\n\n"
        f"{_format_screen_metadata(meta)}\n"
        f"LESSON_BLOCK (STRICT source for the static answer):\n{block_text}\n\n"
        f"{recent_block}"
        f"{prior_block}\n"
        f"Learner just said: {q}\n\n"
        "Required process:\n"
        "1) Classify request_type (SECTION 2).\n"
        "2) Set coverage: fully_covered | needs_generation | out_of_scope.\n"
        "3) Write answer for the static pass (SECTION 1 + 3).\n"
        "4) Plain spoken text. No Markdown.\n"
        "Return ONLY valid JSON:\n"
        '{"answer": "<spoken teacher reply>", '
        '"request_type": "<DIRECT_FACTUAL|WHY_OR_HOW|CONFUSION|DIFFERENT_EXAMPLE|FOLLOW_UP_SAME_TOPIC>", '
        '"coverage": "<fully_covered|needs_generation|out_of_scope>"}\n'
    )

    request_type: RequestType | None = None
    coverage: Coverage | None = None
    static_answer = (
        "No worries. Tell me which part of this screen feels unclear, "
        "and I will walk you through that piece first."
    )

    try:
        # Fast-tier JSON completion (same family as practice_react). Situation
        # lives in the user message so TUTOR_SYSTEM stays byte-identical.
        # api_key is kept on the public signature; openai_chat_json uses settings.
        out = await openai_chat_json(
            TUTOR_SYSTEM,
            user_content,
            model=TUTOR_CHAT_MODEL,
            temperature=0.3,
            timeout=12.0,
        )
        if isinstance(out.get("answer"), str) and out["answer"].strip():
            static_answer = out["answer"].strip()
        request_type = _normalize_request_type(out.get("request_type"))
        coverage = _normalize_coverage(out.get("coverage"))
    except Exception as e:
        logger.warning("read block tutor static pass failed: %s", e)

    # Explicit "another example" → always treat as DIFFERENT_EXAMPLE needing generation
    if _looks_like_different_example_ask(q):
        request_type = request_type or "DIFFERENT_EXAMPLE"
        coverage = "needs_generation"

    # Heuristic: contrast-pair screens still need a fresh example when asked
    if request_type == "DIFFERENT_EXAMPLE":
        coverage = "needs_generation"

    if coverage is None:
        coverage = "fully_covered"

    if coverage == "out_of_scope":
        warn_tutor_answer_source(
            answer_source="static",
            request_type=request_type,
            coverage=coverage,
            preview=static_answer,
        )
        return TutorChatResult(
            answer=static_answer,
            answer_source="static",
            request_type=request_type,
            coverage=coverage,
        )

    if not _should_attempt_generation(
        request_type=request_type,
        coverage=coverage,
        meta=meta,
        question=q,
        module_title=module_title,
    ):
        warn_tutor_answer_source(
            answer_source="static",
            request_type=request_type,
            coverage=coverage,
            preview=static_answer,
        )
        return TutorChatResult(
            answer=static_answer,
            answer_source="static",
            request_type=request_type,
            coverage=coverage,
        )

    generated = await _generate_scoped_tutor_answer(
        block_id=block_id,
        module_title=module_title,
        block_title=block_title,
        block_text=block_text,
        question=q,
        company_context=company_context,
        module_content_digest=module_content_digest,
        skill_scope=skill_scope,
        request_type=request_type,
        prior_chat_block=prior_block,
        fallback=static_answer,
    )
    if generated:
        warn_tutor_answer_source(
            answer_source="generated",
            request_type=request_type,
            coverage=coverage,
            preview=generated,
        )
        return TutorChatResult(
            answer=generated,
            answer_source="generated",
            request_type=request_type,
            coverage=coverage,
        )

    # Generation failed — never leave the learner with a "can't create example" refuse
    # when they explicitly asked for another example.
    final = static_answer
    if request_type == "DIFFERENT_EXAMPLE" or _looks_like_different_example_ask(q):
        low = static_answer.lower()
        if any(
            p in low
            for p in (
                "can't create",
                "cannot create",
                "can't give a new",
                "beyond the",
                "only has one example",
                "two shown",
            )
        ):
            final = (
                "Sure. Try this version: keep the benefit concrete and buyer-facing, "
                "like the stronger line on this screen — practice before high-value calls, "
                "not a vague training tool claim. Want one more?"
            )

    warn_tutor_answer_source(
        answer_source="static",
        request_type=request_type,
        coverage=coverage,
        preview=final,
    )
    return TutorChatResult(
        answer=final,
        answer_source="static",
        request_type=request_type,
        coverage=coverage,
    )
