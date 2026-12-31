"""
Extract practice scenarios from uploaded documents (RAG-lite chunk selection + LLM draft).
"""

from __future__ import annotations

import logging
import re
from typing import List, Optional, Tuple

from app.config import settings
from app.features.hatch_admin.doc_extract import extract_text
from app.features.hatch_ai.llm import openai_chat_json
from app.features.onboarding_rag.chunking import chunk_document
from app.features.onboarding_rag.extraction import text_to_document

logger = logging.getLogger(__name__)

MAX_DRAFT_INPUT_CHARS = 14_000
MAX_USER_PROMPT_CHARS = 2_000
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_SCENARIOS_PER_DOCUMENT = 12

_SCENARIO_BOUNDARY = re.compile(
    r"(?im)(?:^|\n)\s*(?:"
    r"scenario\s*(?:#?\d+|[a-z0-9]+)?\s*[:.\-–—)]|"
    r"(?:practice\s+)?(?:call|role[\s-]?play)\s*(?:#?\d+)?\s*[:.\-–—)]|"
    r"\d{1,2}[\.)]\s+[A-Za-z]|"
    r"(?:part|case|situation)\s+\d+\s*[:.\-–—)]"
    r")"
)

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
        raise ValueError("Could not read text from this file. Try PDF or Word (.pdf, .docx).")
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


def looks_like_scenario_list(text: str) -> bool:
    """Heuristic: numbered / labeled scenario blocks in an uploaded list."""
    if not (text or "").strip():
        return False
    matches = list(_SCENARIO_BOUNDARY.finditer(text))
    if len(matches) >= 2:
        return True
    lowered = text.lower()
    scenario_hits = len(re.findall(r"\bscenario\b", lowered))
    return scenario_hits >= 3


def split_scenario_sections(text: str) -> List[str]:
    """Split a list-style document into sections when boundaries are clear."""
    normalized = (text or "").strip()
    if not normalized:
        return []
    matches = list(_SCENARIO_BOUNDARY.finditer(normalized))
    if len(matches) < 2:
        return [normalized]
    sections: List[str] = []
    for i, match in enumerate(matches):
        start = match.start()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(normalized)
        piece = normalized[start:end].strip()
        if len(piece) >= 20:
            sections.append(piece)
    return sections or [normalized]


def select_document_excerpt_for_scenarios(full_text: str, user_prompt: str = "") -> Tuple[str, str]:
    """
    Prefer covering every listed scenario section for multi-extract.
    Falls back to ranked excerpt when the doc is not list-like.
    """
    normalized = full_text.strip()
    if len(normalized) <= MAX_DRAFT_INPUT_CHARS:
        return normalized, _brief_summary(normalized)

    sections = split_scenario_sections(normalized)
    if len(sections) >= 2:
        budget = MAX_DRAFT_INPUT_CHARS
        per = max(500, budget // min(len(sections), MAX_SCENARIOS_PER_DOCUMENT))
        selected: List[str] = []
        total = 0
        for idx, section in enumerate(sections[:MAX_SCENARIOS_PER_DOCUMENT]):
            piece = section.strip()
            if len(piece) > per:
                piece = piece[: per - 1].rstrip() + "…"
            if total + len(piece) > budget:
                remaining = budget - total
                if remaining > 300:
                    selected.append(piece[:remaining])
                break
            selected.append(f"[Scenario block {idx + 1}]\n{piece}")
            total += len(piece) + 24
        excerpt = "\n\n---\n\n".join(selected)
        return excerpt, _brief_summary(excerpt)

    return select_document_excerpt(normalized, user_prompt)


_ITEM_JSON_KEYS = """Each scenario object must include:
- title (short scenario card title)
- description (2-3 sentences for the rep — what is happening)
- persona_name (fresh realistic first + last name; do NOT default to Jordan, Alex, Casey, Morgan, Taylor, Jamie, Riley, Avery, Quinn, or Cameron)
- persona_disc_type (D/I/S/C)
- difficulty (easy|medium|hard)
- opening_line (first line the prospect might say)
- situation_brief (3-5 sentences of context for the rep)
- objection_patterns (array of 3-5 short buyer objections)
- background (2-3 sentences persona backstory)
- tone (short phrase)
- gender (male|female|non-binary|null)
- industry (short)
- document_summary (1-2 sentences: what you used from the document for THIS scenario)
- practice_prompt (150-400 words: full scenario brief the voice bot should follow; buyer-side only)
- system_prompt (150-350 words: voice AI instructions; persona is ONLY the buyer; user is the seller)"""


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
        role_line = "The human user is the dealership sales or BDC rep. The AI persona must be the shopper/prospect only."

    json_keys = """Return JSON with these keys:
- title (short scenario card title reflecting the user's request)
- description (2-3 sentences for the rep — what is happening; must match the request)
- persona_name (fresh realistic first + last name; do NOT default to Jordan, Alex, Casey, Morgan, Taylor, Jamie, Riley, Avery, Quinn, or Cameron)
- persona_disc_type (D/I/S/C)
- difficulty (easy|medium|hard)
- opening_line (first line the prospect might say; aligned with the request)
- situation_brief (3-5 sentences of context for the rep; aligned with the request)
- objection_patterns (array of 3-5 short buyer objections that fit the request)
- background (2-3 sentences persona backstory grounded in the request)
- tone (short phrase)
- gender (male|female|non-binary|null)
- industry (short)
- document_summary (1-2 sentences: what you used from the document, or null if none)
- practice_prompt (150-400 words: full scenario brief the voice bot should follow; buyer-side only; MUST encode the user's request)
- system_prompt (150-350 words: voice AI instructions; persona is ONLY the buyer; user is the seller; MUST follow the user's request)"""

    has_doc = bool((document_excerpt or "").strip())
    has_user = bool((user_prompt or "").strip())

    if has_doc and has_user:
        system = f"""You create ONE voice-practice scenario for a sales training app from a document PLUS the user's scenario description.

{role_line}

{json_keys}

PRIMARY: Honor the user's scenario description — role, situation, objections, and tone they asked for.
SECONDARY: Use document excerpts for concrete facts (names, numbers, products, constraints).
Do not invent a different scenario. Do not contradict the document or the user's request."""
        user = f"""Vertical hub: {hid}

User's scenario description (PRIMARY — match this closely):
{user_prompt}

Document excerpts (facts to ground the scenario):
{document_excerpt}

Company / offer context (background only — do not replace the user's request):
{company_context}

Create one realistic practice scenario that clearly matches the user's description."""
    elif has_doc:
        system = f"""You extract ONE voice-practice scenario from a document for a sales training app.

{role_line}

{json_keys}

Ground the scenario in the document excerpts. Do not invent facts that contradict the source."""
        user = f"""Vertical hub: {hid}

Document excerpts:
{document_excerpt}

Company / offer context (background only):
{company_context}

Extract one realistic practice scenario from the document."""
    else:
        system = f"""You create ONE voice-practice scenario from the user's free-text description for a sales training app.

{role_line}

{json_keys}

The user's scenario description is the ONLY source of truth for what this practice is about.
Every field (title, description, situation_brief, objections, practice_prompt, system_prompt) MUST clearly reflect that description.
Do not substitute a generic buyer scenario. Do not invent an unrelated industry story.
Use company context only for light realism (products, market), never to override the user's request."""
        user = f"""Vertical hub: {hid}

User's scenario description (PRIMARY — build the entire scenario from this):
{user_prompt}

Company / offer context (background only — do not replace the user's request):
{company_context}

Create one realistic practice scenario that matches the user's description as closely as possible."""

    return system, user


def _multi_draft_prompts(
    company_context: str,
    user_prompt: str,
    document_excerpt: str,
    hub_id: str,
    max_scenarios: int,
) -> Tuple[str, str]:
    hid = (hub_id or "real-estate").strip().lower()
    role_line = (
        "The human user is the sales professional. The AI persona must be the buyer/prospect only."
    )
    if hid == "automobile":
        role_line = (
            "The human user is the dealership sales or BDC rep. "
            "Each AI persona must be the shopper/prospect only."
        )

    notes = (user_prompt or "").strip()
    notes_block = (
        f"\nUser notes (apply to all scenarios when relevant):\n{notes}\n" if notes else ""
    )

    system = f"""You extract MULTIPLE distinct voice-practice scenarios from a document for a sales training app.

{role_line}

The document may contain a list / catalog of practice situations. Extract EVERY distinct practice scenario you can identify (up to {max_scenarios}).
Do NOT collapse the list into a single blended scenario.
If the document only contains one scenario, return an array with one item.

Return JSON with this shape:
{{
  "scenarios": [ {{ ...scenario fields... }}, ... ]
}}

{_ITEM_JSON_KEYS}

Each scenario must be self-contained, with its own buyer persona and situation.
Use different persona_name values across scenarios.
Ground each scenario in the document; do not invent facts that contradict the source."""

    user = f"""Vertical hub: {hid}
{notes_block}
Document excerpts (may include multiple labeled scenario blocks):
{document_excerpt}

Company / offer context (background only):
{company_context}

Extract every distinct practice scenario from the document (1–{max_scenarios}). Return JSON with a "scenarios" array."""

    return system, user


def _fallback_draft(user_prompt: str, document_excerpt: str, hub_id: str) -> dict:
    from app.features.playground.service import _pick_persona_name

    name, gender = _pick_persona_name(user_prompt or document_excerpt or hub_id)
    title = "Document-based practice"
    if user_prompt.strip():
        title = user_prompt.strip()[:80]
    prompt_body = (user_prompt or document_excerpt).strip()
    return {
        "title": title,
        "description": user_prompt.strip()[:500]
        or "Practice call based on your uploaded material.",
        "persona_name": name,
        "persona_disc_type": "I",
        "difficulty": "medium",
        "opening_line": "Thanks for reaching out — I've got a few questions before we go further.",
        "situation_brief": _brief_summary(user_prompt or document_excerpt, 600),
        "objection_patterns": [
            "I need to understand the numbers first",
            "We're comparing other options",
            "I'm not ready to decide today",
        ],
        "background": (
            f"Buyer in a practice scenario described by the rep: {user_prompt.strip()[:400]}"
            if user_prompt.strip()
            else "Buyer evaluating options based on the uploaded material."
        ),
        "tone": "Cautious, practical",
        "gender": gender,
        "industry": "General",
        "document_summary": _brief_summary(document_excerpt, 240) if document_excerpt else None,
        "practice_prompt": prompt_body[:4000] or "Practice call with a realistic buyer.",
        "system_prompt": "",
        "tags": [hub_id.replace("-", "_"), "document" if document_excerpt else "custom"],
    }


def _fallback_drafts_from_sections(
    user_prompt: str, document_excerpt: str, hub_id: str
) -> List[dict]:
    sections = split_scenario_sections(document_excerpt)
    if len(sections) < 2:
        return [_fallback_draft(user_prompt, document_excerpt, hub_id)]
    drafts: List[dict] = []
    for idx, section in enumerate(sections[:MAX_SCENARIOS_PER_DOCUMENT]):
        draft = _fallback_draft(user_prompt or section[:120], section, hub_id)
        draft["title"] = _brief_summary(section, 80) or f"Scenario {idx + 1}"
        draft["description"] = _brief_summary(section, 400)
        draft["situation_brief"] = _brief_summary(section, 600)
        draft["practice_prompt"] = section[:4000]
        drafts.append(draft)
    return drafts


def _normalize_scenarios_payload(raw: object) -> List[dict]:
    """Accept {scenarios:[...]}, {drafts:[...]}, or a single scenario object."""
    if isinstance(raw, list):
        return [item for item in raw if isinstance(item, dict)]
    if not isinstance(raw, dict):
        return []
    for key in ("scenarios", "drafts", "items"):
        value = raw.get(key)
        if isinstance(value, list):
            return [item for item in value if isinstance(item, dict)]
    # Single scenario object (legacy)
    if raw.get("title") or raw.get("practice_prompt") or raw.get("persona_name"):
        return [raw]
    return []


async def generate_scenario_draft_from_sources(
    *,
    company_context: str,
    user_prompt: str,
    document_text: Optional[str],
    hub_id: str,
) -> dict:
    """Backward-compatible: return the first draft from multi extraction."""
    drafts = await generate_scenario_drafts_from_sources(
        company_context=company_context,
        user_prompt=user_prompt,
        document_text=document_text,
        hub_id=hub_id,
    )
    return drafts[0]


async def generate_scenario_drafts_from_sources(
    *,
    company_context: str,
    user_prompt: str,
    document_text: Optional[str],
    hub_id: str,
    rules: Optional[List[str]] = None,
) -> List[dict]:
    """
    Build one or more reviewable scenario drafts.
    Documents: extract every distinct scenario (list PDFs → many drafts).
    Text-only: always a single draft.
    """
    from app.voice.roleplay_guidelines import with_guidelines

    user_prompt = (user_prompt or "").strip()[:MAX_USER_PROMPT_CHARS]
    doc_text = (document_text or "").strip()

    if not user_prompt and not doc_text:
        raise ValueError("Add a short scenario description or upload a document.")

    source = "document" if doc_text else "text"

    # Text-only → single scenario
    if not doc_text:
        system, user = _draft_prompts(company_context, user_prompt, "", hub_id)
        system = with_guidelines(system, rules or [])
        try:
            raw = await openai_chat_json(
                system,
                user,
                model=settings.DEFAULT_CHAT_MODEL,
                temperature=0.5,
                timeout=60.0,
            )
            items = _normalize_scenarios_payload(raw)
            if not items:
                raise ValueError("LLM returned no scenario draft")
            item = items[0]
            item["source"] = source
            return [item]
        except Exception as exc:
            logger.exception("Scenario draft generation failed: %s", exc)
            fallback = _fallback_draft(user_prompt, "", hub_id)
            fallback["source"] = source
            return [fallback]

    excerpt, doc_summary_hint = select_document_excerpt_for_scenarios(doc_text, user_prompt)
    multi = looks_like_scenario_list(doc_text) or looks_like_scenario_list(excerpt)
    max_n = MAX_SCENARIOS_PER_DOCUMENT

    system, user = _multi_draft_prompts(company_context, user_prompt, excerpt, hub_id, max_n)
    system = with_guidelines(system, rules or [])

    try:
        raw = await openai_chat_json(
            system,
            user,
            model=settings.DEFAULT_CHAT_MODEL,
            temperature=0.45,
            timeout=90.0,
        )
        items = _normalize_scenarios_payload(raw)
        if not items:
            raise ValueError("LLM returned no scenario drafts")
        # If multi prompt somehow returned one blended item but doc is clearly a list,
        # fall back to section-based drafts so we don't lose the list.
        if multi and len(items) == 1 and len(split_scenario_sections(excerpt)) >= 3:
            logger.warning("Multi-scenario doc collapsed to 1 LLM draft; using section fallback")
            items = _fallback_drafts_from_sections(user_prompt, excerpt, hub_id)
        out: List[dict] = []
        for item in items[:max_n]:
            if not item.get("document_summary") and doc_summary_hint:
                item["document_summary"] = doc_summary_hint
            item["source"] = source
            out.append(item)
        return out or [{**_fallback_draft(user_prompt, excerpt, hub_id), "source": source}]
    except Exception as exc:
        logger.exception("Scenario draft generation failed: %s", exc)
        drafts = _fallback_drafts_from_sections(user_prompt, excerpt, hub_id)
        for d in drafts:
            d["source"] = source
        return drafts
