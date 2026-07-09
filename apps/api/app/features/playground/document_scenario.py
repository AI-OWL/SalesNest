"""
Extract practice scenarios from uploaded documents (RAG-lite chunk selection + LLM draft).
"""

from __future__ import annotations

import json
import logging
import re
from typing import List, Optional, Tuple

import httpx

from app.config import settings
from app.features.hatch_admin.doc_extract import extract_text
from app.features.onboarding_rag.extraction import text_to_document
from app.features.onboarding_rag.chunking import chunk_document

logger = logging.getLogger(__name__)

MAX_DRAFT_INPUT_CHARS = 14_000
MAX_USER_PROMPT_CHARS = 2_000
MAX_UPLOAD_BYTES = 10 * 1024 * 1024

_SALES_HINTS = frozenset(
    {
        "buyer",
        "customer",
        "prospect",
        "client",
        "objection",
        "price",
        "budget",
        "deal",
        "negotiation",
        "vehicle",
        "lease",
        "financing",
        "trade",
        "appointment",
        "showroom",
        "lead",
        "call",
        "email",
        "follow",
        "close",
        "pain",
        "need",
        "timeline",
        "decision",
        "stakeholder",
        "manager",
        "cfo",
        "procurement",
    }
)


def extract_upload_text(filename: str, content: bytes, content_type: str) -> str:
    if len(content) > MAX_UPLOAD_BYTES:
        raise ValueError("File is too large. Upload a document under 10 MB.")
    text = extract_text(filename, content, content_type or "application/octet-stream")
    if not text or not text.strip():
        raise ValueError(
            "Could not read text from this file. Try PDF or Word (.pdf, .docx)."
        )
    return text.strip()


def _tokenize_for_rank(text: str) -> set[str]:
    words = re.findall(r"[a-z0-9']+", text.lower())
    return {w for w in words if len(w) > 2}


def select_document_excerpt(full_text: str, user_prompt: str = "") -> Tuple[str, str]:
    """
    Return (excerpt_for_llm, short_summary_hint).
    Uses chunk ranking when the document exceeds the LLM window.
    """
    normalized = full_text.strip()
    if len(normalized) <= MAX_DRAFT_INPUT_CHARS:
        return normalized, _brief_summary(normalized)

    doc = text_to_document("upload", normalized, "document")
    chunks = chunk_document(doc)
    if not chunks:
        clipped = normalized[:MAX_DRAFT_INPUT_CHARS]
        return clipped, _brief_summary(clipped)

    query_tokens = _tokenize_for_rank(user_prompt)
    query_tokens |= _SALES_HINTS

    def score_chunk(text: str) -> int:
        tokens = _tokenize_for_rank(text)
        return len(tokens & query_tokens)

    ranked = sorted(chunks, key=lambda c: score_chunk(c.content_text), reverse=True)

    selected: List[str] = []
    total = 0
    seen_hashes: set[str] = set()
    for chunk in ranked:
        if chunk.content_hash in seen_hashes:
            continue
        piece = chunk.content_text.strip()
        if not piece:
            continue
        if total + len(piece) > MAX_DRAFT_INPUT_CHARS:
            remaining = MAX_DRAFT_INPUT_CHARS - total
            if remaining > 400:
                selected.append(piece[:remaining])
                total += remaining
            break
        selected.append(piece)
        seen_hashes.add(chunk.content_hash)
        total += len(piece) + 2
        if total >= MAX_DRAFT_INPUT_CHARS:
            break

    if not selected:
        clipped = normalized[:MAX_DRAFT_INPUT_CHARS]
        return clipped, _brief_summary(clipped)

    excerpt = "\n\n---\n\n".join(selected)
    return excerpt, _brief_summary(excerpt)


def _brief_summary(text: str, max_len: int = 280) -> str:
    compact = re.sub(r"\s+", " ", text).strip()
    if len(compact) <= max_len:
        return compact
    return compact[: max_len - 1].rstrip() + "…"


def _draft_prompts(
    company_context: str,
    user_prompt: str,
    document_excerpt: str,
    hub_id: str,
) -> Tuple[str, str]:
    hid = (hub_id or "real-estate").strip().lower()
    role_line = (
        "The human user is the sales professional. The AI persona must be the buyer/prospect only."
    )
    if hid == "automobile":
        role_line = (
            "The human user is the dealership sales or BDC rep. The AI persona must be the shopper/prospect only."
        )

    system = f"""You extract ONE voice-practice scenario from source material for a sales training app.

{role_line}

Return JSON with these keys:
- title (short scenario card title)
- description (2-3 sentences for the rep — what is happening)
- persona_name
- persona_disc_type (D/I/S/C)
- difficulty (easy|medium|hard)
- opening_line (first line the prospect might say)
- situation_brief (3-5 sentences of context for the rep)
- objection_patterns (array of 3-5 short buyer objections)
- background (2-3 sentences persona backstory)
- tone (short phrase)
- gender (male|female|non-binary|null)
- industry (short)
- document_summary (1-2 sentences: what you used from the document)
- practice_prompt (150-400 words: full scenario brief the voice bot should follow; buyer-side only)
- system_prompt (150-350 words: voice AI instructions; persona is ONLY the buyer; user is the seller)

Ground the scenario in the document excerpts. If the user added notes, merge them. Do not invent facts that contradict the source."""

    user = f"""Company context:
{company_context}

User notes:
{user_prompt or "(none)"}

Document excerpts:
{document_excerpt}

Vertical hub: {hid}

Extract one realistic practice scenario."""

    return system, user


def _fallback_draft(user_prompt: str, document_excerpt: str, hub_id: str) -> dict:
    name = "Practice Client"
    title = "Document-based practice"
    if user_prompt.strip():
        title = user_prompt.strip()[:80]
    return {
        "title": title,
        "description": user_prompt.strip()[:500]
        or "Practice call based on your uploaded material.",
        "persona_name": name,
        "persona_disc_type": "I",
        "difficulty": "medium",
        "opening_line": "Thanks for reaching out — I've got a few questions before we go further.",
        "situation_brief": _brief_summary(document_excerpt or user_prompt, 600),
        "objection_patterns": [
            "I need to understand the numbers first",
            "We're comparing other options",
            "I'm not ready to decide today",
        ],
        "background": "Buyer evaluating options based on the uploaded material.",
        "tone": "Cautious, practical",
        "gender": None,
        "industry": "General",
        "document_summary": _brief_summary(document_excerpt, 240),
        "practice_prompt": (user_prompt or document_excerpt)[:4000],
        "system_prompt": "",
        "tags": [hub_id.replace("-", "_"), "document"],
    }


async def generate_scenario_draft_from_sources(
    *,
    company_context: str,
    user_prompt: str,
    document_text: Optional[str],
    hub_id: str,
) -> dict:
    user_prompt = (user_prompt or "").strip()[:MAX_USER_PROMPT_CHARS]
    doc_text = (document_text or "").strip()

    if not user_prompt and not doc_text:
        raise ValueError("Add a short scenario description or upload a document.")

    excerpt = doc_text
    doc_summary_hint = ""
    if doc_text:
        excerpt, doc_summary_hint = select_document_excerpt(doc_text, user_prompt)

    system, user = _draft_prompts(company_context, user_prompt, excerpt, hub_id)

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.DEFAULT_CHAT_MODEL,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": user},
                    ],
                    "response_format": {"type": "json_object"},
                    "reasoning_effort": "minimal",
                    "temperature": 0.5,
                },
            )
            response.raise_for_status()
            data = response.json()
            raw = json.loads(data["choices"][0]["message"]["content"])
            if not isinstance(raw, dict):
                raise ValueError("LLM returned non-object JSON for scenario draft")
            if not raw.get("document_summary") and doc_summary_hint:
                raw["document_summary"] = doc_summary_hint
            raw["source"] = "document" if doc_text else "text"
            return raw
    except Exception as exc:
        logger.exception("Scenario draft generation failed: %s", exc)
        return _fallback_draft(user_prompt, excerpt, hub_id)
