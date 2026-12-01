"""
Feature 1 — deferred post-read comprehension pack generation (Phase 2a′).

After each read block's final payload exists, generate a nested ``postReadCheck``
(3 typed items + alternates + explanations) grounded in that lesson's text.
Merged into the read block JSONB (not a separate block_flow screen).

Production: invalid/failed generation → catalog placeholder pack (never silent skip).
CI / pytest / HATCH_POST_READ_CHECK_STRICT=1: hard-fail instead of placeholder.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any, Dict, List, Optional, Sequence, Tuple

from app.prompts.loader import render_prompt

logger = logging.getLogger(__name__)

POST_READ_CHECK_ITEM_COUNT = 3
MAX_POST_READ_CHECK_ATTEMPTS = 3
ALLOWED_CHECKPOINT_TYPES = frozenset(
    {
        "checkpoint_fill_blank",
        "checkpoint_traffic_light",
        "checkpoint_predict_reveal",
        "checkpoint_tune_the_line",
        "checkpoint_build_response",
        "checkpoint_circle_category",
        "checkpoint_rank_priority",
        "checkpoint_mcq",
        "checkpoint_true_false",
        "checkpoint_type_answer",
    }
)

# Three-axis portfolio — rotate preferred type per pack so natural mix stays balanced.
_AXIS_RECALL = (
    "checkpoint_mcq",
    "checkpoint_true_false",
    "checkpoint_type_answer",
    "checkpoint_fill_blank",
)
_AXIS_STRUCTURE = (
    "checkpoint_rank_priority",
    "checkpoint_build_response",
    "checkpoint_predict_reveal",
)
_AXIS_CLASSIFY = (
    "checkpoint_traffic_light",
    "checkpoint_circle_category",
    "checkpoint_tune_the_line",
)


def pick_axis_slot_types(
    *,
    lesson_title: str = "",
    module_title: str = "",
) -> Dict[str, Any]:
    """
    Deterministic per-lesson preferred types across RECALL / STRUCTURE / CLASSIFY.

    Soft-rotates so over many lessons every type gets a turn as the preferred pick
    inside its axis, without a global "always include X" mandate.
    """
    import hashlib

    digest = hashlib.md5(f"{module_title}|{lesson_title}".encode("utf-8")).hexdigest()
    seed = int(digest[:8], 16)
    recall = _AXIS_RECALL[seed % len(_AXIS_RECALL)]
    structure = _AXIS_STRUCTURE[(seed // 4) % len(_AXIS_STRUCTURE)]
    classify = _AXIS_CLASSIFY[(seed // 12) % len(_AXIS_CLASSIFY)]
    return {
        "recall": recall,
        "structure": structure,
        "classify": classify,
        "preferred_types": [recall, structure, classify],
        "recall_axis": list(_AXIS_RECALL),
        "structure_axis": list(_AXIS_STRUCTURE),
        "classify_axis": list(_AXIS_CLASSIFY),
    }


def pack_covers_three_axes(pack: Any) -> bool:
    """True when the 3 items land in three different portfolio axes."""
    items = _as_list(_as_record(pack).get("items"))
    types = {_str(it.get("type")) for it in items if isinstance(it, dict)}
    if len(types) < 3:
        return False
    recall = types & set(_AXIS_RECALL)
    structure = types & set(_AXIS_STRUCTURE)
    classify = types & set(_AXIS_CLASSIFY)
    return bool(recall) and bool(structure) and bool(classify)


_PLACEHOLDER_EXPLANATION = (
    "This is a placeholder check while lesson-specific questions are authored. "
    "Focus on the principle, then try again."
)

# Injected when the model omits explanation; detectable for quality measurement.
SALVAGE_EXPLANATION_MARKER = "Correct — this matches"
_SALVAGE_EXPLANATION_TAIL = "Re-read that beat if it felt fuzzy."


def is_salvage_explanation(text: Any) -> bool:
    """True when explanation was (or looks like) our generic salvage fill."""
    t = _str(text)
    if not t:
        return False
    return t.startswith(SALVAGE_EXPLANATION_MARKER) or _SALVAGE_EXPLANATION_TAIL in t


def build_salvage_explanation(taught_point: str = "") -> str:
    tip = _str(taught_point) or "the point this lesson just taught"
    return f"{SALVAGE_EXPLANATION_MARKER} {tip}. {_SALVAGE_EXPLANATION_TAIL}"


def strict_post_read_checks() -> bool:
    """Hard-fail missing/invalid packs in CI/tests (never ship silent gaps)."""
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return True
    flag = (os.environ.get("HATCH_POST_READ_CHECK_STRICT") or "").strip().lower()
    return flag in ("1", "true", "yes", "on")


def is_read_block_type(block_type: str) -> bool:
    b = str(block_type or "").strip()
    return b == "read" or b.startswith("read_")


def _str(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def _as_record(value: Any) -> Dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _as_list(value: Any) -> List[Any]:
    return value if isinstance(value, list) else []


def extract_read_lesson_text(content: Any, *, max_chars: int = 4500) -> str:
    """Flatten a read payload into grounding prose for the post-read LLM call."""
    raw = _as_record(content)
    if "postReadCheck" in raw:
        raw = {k: v for k, v in raw.items() if k != "postReadCheck"}

    chunks: List[str] = []

    def add(text: str) -> None:
        t = " ".join(_str(text).split())
        if t:
            chunks.append(t)

    title = _str(raw.get("title")) or _str(raw.get("topic"))
    if title:
        add(f"Title: {title}")

    for key in ("sections", "reading_sections", "moments", "cards", "content", "blocks"):
        for item in _as_list(raw.get(key)):
            if isinstance(item, str):
                add(item)
                continue
            row = _as_record(item)
            heading = (
                _str(row.get("heading"))
                or _str(row.get("title"))
                or _str(row.get("label"))
                or _str(row.get("topic"))
            )
            body = (
                _str(row.get("body"))
                or _str(row.get("text"))
                or _str(row.get("content"))
                or _str(row.get("prospectQuestion"))
            )
            good = _str(row.get("goodResponse")) or _str(row.get("good_example"))
            bad = _str(row.get("badResponse")) or _str(row.get("bad_example"))
            if heading:
                add(heading)
            if body:
                add(body)
            if good:
                add(f"Strong example: {good}")
            if bad:
                add(f"Weak example: {bad}")
            # Nested moments inside a section
            for mom in _as_list(row.get("moments")):
                m = _as_record(mom)
                add(_str(m.get("text")) or _str(m.get("content")))

    body_top = _str(raw.get("body"))
    if body_top:
        add(body_top)

    for beat in _as_list(raw.get("spokenBeats")):
        add(_str(beat))

    text = "\n".join(chunks)
    if len(text) > max_chars:
        return text[: max_chars - 20] + "\n…[truncated]"
    return text


def _variant_has_explanation(variant: Any) -> bool:
    row = _as_record(variant)
    expl = _str(row.get("explanation"))
    if expl:
        return True
    # Predict-reveal may only ship reveal; treat as explanation for validation.
    return bool(_str(row.get("reveal")))


def _normalize_variant(
    variant: Any,
    *,
    taught_point: str = "",
    allow_salvage: bool = False,
    block_type: str = "",
) -> Dict[str, Any]:
    row = dict(_as_record(variant))
    # Coerce true/false string → bool for checkpoint_true_false payloads.
    looks_tf = block_type == "checkpoint_true_false" or (
        "correct" in row and "options" not in row and "question" not in row
    )
    if looks_tf and "correct" in row:
        c = row.get("correct")
        if isinstance(c, str):
            low = c.strip().lower()
            if low in ("true", "1", "yes"):
                row["correct"] = True
            elif low in ("false", "0", "no"):
                row["correct"] = False
        # Models often omit statement while still emitting correct + explanation.
        if not _str(row.get("statement")):
            tip = _str(taught_point)
            if tip:
                row["statement"] = tip
    if block_type == "checkpoint_type_answer" or ("acceptedAnswers" in row and "prompt" in row):
        from app.features.hatch_courses.ai_content_generator import (
            widen_type_answer_accepted_answers,
        )

        row = widen_type_answer_accepted_answers(row)
    expl = _str(row.get("explanation"))
    reveal = _str(row.get("reveal"))
    if not expl and reveal:
        row["explanation"] = reveal
        expl = reveal
    elif expl and not reveal and "correctIndex" in row:
        row["reveal"] = expl
    # Prefer model-authored coaching copy. Salvage only as a last resort after retries.
    if not _str(row.get("explanation")):
        if allow_salvage:
            row["explanation"] = build_salvage_explanation(taught_point)
        # else leave empty — validation rejects the pack so generate can retry
    if "correctIndex" in row and not _str(row.get("reveal")):
        # Prefer real explanation; do not invent salvage reveal unless allowed
        if _str(row.get("explanation")):
            row["reveal"] = _str(row.get("explanation"))
        elif allow_salvage:
            row["reveal"] = build_salvage_explanation(taught_point)
            row["explanation"] = row["reveal"]
    return row


def pack_has_salvage_explanation(pack: Any) -> bool:
    """True if any variant still carries the generic salvage explanation."""
    data = _as_record(pack)
    for item in _as_list(data.get("items")):
        row = _as_record(item)
        for var in [_as_record(row.get("primary"))] + [
            _as_record(a) for a in _as_list(row.get("alternates"))
        ]:
            if is_salvage_explanation(var.get("explanation")) or is_salvage_explanation(
                var.get("reveal")
            ):
                return True
    return False


def explanation_gap_report(raw: Any) -> List[str]:
    """Human-readable list of variants missing a real explanation in raw LLM JSON."""
    data = raw
    if isinstance(raw, dict) and isinstance(raw.get("postReadCheck"), dict):
        data = raw["postReadCheck"]
    if not isinstance(data, dict):
        return ["response is not an object"]

    gaps: List[str] = []
    for i, item in enumerate(_as_list(data.get("items"))):
        row = _as_record(item)
        itype = _str(row.get("type")) or f"item[{i}]"
        primary = _coerce_item_primary(row)
        variants: List[Tuple[str, Any]] = [("primary", primary)]
        for j, alt in enumerate(_as_list(row.get("alternates"))):
            variants.append((f"alternates[{j}]", alt))
        for label, var in variants:
            v = _as_record(var)
            expl = _str(v.get("explanation"))
            reveal = _str(v.get("reveal"))
            if expl or reveal:
                if is_salvage_explanation(expl) or is_salvage_explanation(reveal):
                    gaps.append(f"{itype}.{label}: salvage/generic explanation not allowed")
                continue
            gaps.append(f"{itype}.{label}: missing explanation")
    return gaps


_ITEM_META_KEYS = frozenset(
    {
        "id",
        "type",
        "taughtPoint",
        "taught_point",
        "primary",
        "alternates",
        "version",
    }
)


def _coerce_item_primary(row: Dict[str, Any]) -> Any:
    """
    Lift flat type-payload fields onto ``primary`` when the model nests poorly.

    Some completions put traffic_light / predict_reveal fields on the item root
    instead of under ``primary``.
    """
    primary = row.get("primary")
    if isinstance(primary, dict) and primary:
        return primary
    lifted = {k: v for k, v in row.items() if k not in _ITEM_META_KEYS}
    return lifted if lifted else primary


def validate_post_read_check(value: Any) -> Tuple[bool, str]:
    """Return (ok, reason)."""
    if not isinstance(value, dict):
        return False, "postReadCheck must be an object"
    if value.get("version") != 1:
        return False, "version must be 1"
    items = value.get("items")
    if not isinstance(items, list) or len(items) != POST_READ_CHECK_ITEM_COUNT:
        return False, f"items must be length {POST_READ_CHECK_ITEM_COUNT}"

    # Lazy import to reuse generator payload checks.
    from app.features.hatch_courses.ai_content_generator import _checkpoint_payload_valid

    for i, item in enumerate(items):
        row = _as_record(item)
        itype = _str(row.get("type"))
        if itype not in ALLOWED_CHECKPOINT_TYPES:
            return False, f"item[{i}] invalid type {itype!r}"
        if not _str(row.get("id")):
            return False, f"item[{i}] missing id"
        primary = _normalize_variant(row.get("primary"), block_type=itype)
        if not _variant_has_explanation(primary):
            return False, f"item[{i}] primary missing explanation"
        if not _checkpoint_payload_valid(itype, primary):
            return False, f"item[{i}] primary failed payload validation"
        alts = _as_list(row.get("alternates"))
        if len(alts) < 1:
            return False, f"item[{i}] needs at least one alternate"
        for j, alt in enumerate(alts):
            av = _normalize_variant(alt, block_type=itype)
            if not _variant_has_explanation(av):
                return False, f"item[{i}] alternate[{j}] missing explanation"
            if not _checkpoint_payload_valid(itype, av):
                return False, f"item[{i}] alternate[{j}] failed payload validation"
    return True, ""


def _with_explanation(
    payload: Dict[str, Any], explanation: str = _PLACEHOLDER_EXPLANATION
) -> Dict[str, Any]:
    out = dict(payload)
    out["explanation"] = explanation
    if "correctIndex" in out and not _str(out.get("reveal")):
        out["reveal"] = explanation
    return out


def catalog_example_variant(block_type: str) -> Dict[str, Any]:
    """Mirror FE catalog examples for placeholder packs."""
    if block_type == "checkpoint_fill_blank":
        return _with_explanation(
            {
                "sentence": (
                    "When a buyer says price is the issue, start by ___ before defending the number."
                ),
                "options": [
                    "naming the concern and asking what 'expensive' means",
                    "listing every feature that justifies the cost",
                    "offering a discount to keep the deal moving",
                ],
                "correct": "naming the concern and asking what 'expensive' means",
            }
        )
    if block_type == "checkpoint_predict_reveal":
        return _with_explanation(
            {
                "question": "After you acknowledge a price objection, what usually happens next?",
                "options": [
                    "The buyer softens and names what 'expensive' really means",
                    "The buyer immediately asks for a discount percentage",
                ],
                "correctIndex": 0,
                "reveal": (
                    "Naming the concern first often opens the real constraint — "
                    "budget process, comparison, or timing — not a discount demand."
                ),
            },
            "Naming the concern first often opens the real constraint — "
            "budget process, comparison, or timing — not a discount demand.",
        )
    if block_type == "checkpoint_traffic_light":
        return _with_explanation(
            {
                "prompt": "Sort each first-touch LinkedIn line by quality.",
                "greenLabel": "Send it",
                "yellowLabel": "Rewrite",
                "redLabel": "Don't send",
                "items": [
                    {
                        "id": "a",
                        "text": (
                            "Saw the Austin eng hiring spike — how are you keeping "
                            "panels out of evenings?"
                        ),
                        "zone": "green",
                    },
                    {
                        "id": "b",
                        "text": "Congrats on the growth — curious if scheduling is getting harder.",
                        "zone": "yellow",
                    },
                    {
                        "id": "c",
                        "text": "We automate interview scheduling with AI. Book a 15-min demo:",
                        "zone": "red",
                    },
                    {
                        "id": "d",
                        "text": "Our platform has Slack nudges, calendar sync, and scorecards.",
                        "zone": "red",
                    },
                ],
            }
        )
    if block_type == "checkpoint_tune_the_line":
        return _with_explanation(
            {
                "leftLabel": "Too soft",
                "rightLabel": "Too pushy",
                "variants": [
                    "No worries — we can talk whenever.",
                    "I hear you on timing — when would a short next step make sense?",
                    "Let's lock a follow-up this week so we don't lose momentum.",
                    "You need to decide by Friday or we walk.",
                ],
                "correctMin": 35,
                "correctMax": 60,
            }
        )
    if block_type == "checkpoint_build_response":
        return _with_explanation(
            {
                "prompt": "Build the reply in the right order.",
                "chips": [
                    "I hear price is front of mind.",
                    "What does expensive look like compared to today?",
                    "If we can show a clear ROI path, what happens next?",
                ],
            }
        )
    if block_type == "checkpoint_circle_category":
        return _with_explanation(
            {
                "buyerLine": "We're happy with what we have — maybe next quarter.",
                "categories": ["Timing / status quo", "Budget", "Authority", "Need unclear"],
                "correct": "Timing / status quo",
            }
        )
    if block_type == "checkpoint_mcq":
        return _with_explanation(
            {
                "question": (
                    "What should you do first when a buyer says " "'we're happy with our ATS'?"
                ),
                "options": [
                    "Acknowledge the ATS, then isolate scheduling friction",
                    "List every HarborFlow feature that beats the ATS",
                    "Offer a discount to switch systems this quarter",
                    "Ask them to forward their ATS contract",
                ],
                "correct": "Acknowledge the ATS, then isolate scheduling friction",
            }
        )
    if block_type == "checkpoint_true_false":
        return _with_explanation(
            {
                "statement": (
                    "You should lead a HarborFlow open with customer logos and ROI "
                    "before naming the buyer's scheduling friction."
                ),
                "correct": False,
            }
        )
    if block_type == "checkpoint_type_answer":
        return _with_explanation(
            {
                "prompt": "In one short phrase: what comes before proof in a strong open?",
                "acceptedAnswers": [
                    "buyer relevance",
                    "relevance",
                    "naming the friction",
                    "a specific observation",
                    "diagnose the problem first",
                    "earn relevance before ROI",
                ],
                "keywords": ["relevance"],
                "maxLen": 80,
            }
        )
    # rank_priority default
    return _with_explanation(
        {
            "prompt": "Rank what to clarify first when qualifying.",
            "items": [
                {"id": "1", "text": "The problem they own and feel urgency on"},
                {"id": "2", "text": "Who else influences the decision"},
                {"id": "3", "text": "Preferred timeline for a change"},
                {"id": "4", "text": "Nice-to-have feature wishlist"},
            ],
        }
    )


def build_placeholder_post_read_check() -> Dict[str, Any]:
    types = [
        "checkpoint_fill_blank",
        "checkpoint_circle_category",
        "checkpoint_predict_reveal",
    ]
    items: List[Dict[str, Any]] = []
    for i, t in enumerate(types):
        primary = catalog_example_variant(t)
        alt = dict(catalog_example_variant(t))
        alt["explanation"] = f"{_PLACEHOLDER_EXPLANATION} (related take {i + 2})"
        if "reveal" in alt:
            alt["reveal"] = alt["explanation"]
        items.append(
            {
                "id": f"placeholder-{i + 1}",
                "type": t,
                "taughtPoint": "Placeholder — replace with lesson-specific checks",
                "primary": primary,
                "alternates": [alt],
            }
        )
    from app.features.hatch_courses.checkpoint_content_gate import CONTENT_FALLBACK_FLAG

    return {CONTENT_FALLBACK_FLAG: True, "version": 1, "items": items}


def normalize_post_read_check(
    raw: Any,
    *,
    allow_salvage: bool = False,
) -> Optional[Dict[str, Any]]:
    """Normalize LLM output; return validated pack or None.

    ``allow_salvage``: when True, fill missing explanations with a generic line
    (last resort after retries). Default False so generate can retry for real copy.
    """
    data = raw
    if isinstance(raw, dict) and "postReadCheck" in raw and isinstance(raw["postReadCheck"], dict):
        data = raw["postReadCheck"]
    if not isinstance(data, dict):
        return None

    items_in = _as_list(data.get("items"))
    items_out: List[Dict[str, Any]] = []
    for i, item in enumerate(items_in[:POST_READ_CHECK_ITEM_COUNT]):
        row = _as_record(item)
        itype = _str(row.get("type"))
        if itype not in ALLOWED_CHECKPOINT_TYPES:
            continue
        taught = _str(row.get("taughtPoint")) or _str(row.get("taught_point"))
        primary = _normalize_variant(
            _coerce_item_primary(row),
            taught_point=taught,
            allow_salvage=allow_salvage,
            block_type=itype,
        )
        alts = [
            _normalize_variant(
                a, taught_point=taught, allow_salvage=allow_salvage, block_type=itype
            )
            for a in _as_list(row.get("alternates"))
        ]
        alts = [a for a in alts if a]
        # Schema salvage: primary grounded but alternates omitted → clone once.
        if not alts and primary and _variant_has_explanation(primary):
            alt = dict(primary)
            tip = taught or "a related sub-point from this lesson"
            base_expl = _str(alt.get("explanation"))
            alt["explanation"] = f"{base_expl} (Also check: {tip} from a different angle.)".strip()
            if "reveal" in alt:
                alt["reveal"] = alt["explanation"]
            alts = [alt]
        items_out.append(
            {
                "id": _str(row.get("id")) or f"prc-{i + 1}",
                "type": itype,
                "taughtPoint": taught,
                "primary": primary,
                "alternates": alts,
            }
        )

    pack = {"version": 1, "items": items_out}
    ok, reason = validate_post_read_check(pack)
    if not ok:
        logger.info("normalize_post_read_check rejected: %s", reason)
        return None
    if not allow_salvage and pack_has_salvage_explanation(pack):
        logger.info("normalize_post_read_check rejected: salvage explanation present")
        return None
    return pack


def merge_post_read_check_into_payload(
    payload: Any,
    post_read_check: Dict[str, Any],
) -> Dict[str, Any]:
    base = dict(_as_record(payload))
    base["postReadCheck"] = post_read_check
    return base


def resolve_post_read_check_or_placeholder(
    value: Any,
    *,
    context: str = "",
) -> Tuple[Dict[str, Any], bool]:
    """
    Return (pack, from_placeholder).
    Strict mode raises on invalid; production falls back to placeholder.
    """
    ok, reason = validate_post_read_check(value)
    if ok:
        return value, False  # type: ignore[return-value]

    msg = f"Invalid postReadCheck ({context}): {reason or 'unknown'}"
    if strict_post_read_checks():
        raise ValueError(msg)

    logger.warning("%s — using placeholder pack", msg)
    return build_placeholder_post_read_check(), True


def _repair_user_message(
    gaps: List[str],
    attempt: int,
    *,
    axis_slots: Optional[Dict[str, Any]] = None,
) -> str:
    gap_lines = "\n".join(f"- {g}" for g in (gaps[:12] or ["schema/validation failed"]))
    axis_block = ""
    if axis_slots:
        prefs = axis_slots.get("preferred_types") or []
        axis_block = (
            f"\nTYPE PORTFOLIO for this pack: use these three types "
            f"(or same-axis fallbacks only): {', '.join(prefs)}.\n"
            "One type from RECALL, one from STRUCTURE, one from CLASSIFY — "
            "never MCQ+true_false+fill_blank as the whole pack.\n"
        )
    return (
        f"Attempt {attempt}/{MAX_POST_READ_CHECK_ATTEMPTS} failed validation.\n"
        f"Issues found:\n{gap_lines}\n"
        f"{axis_block}\n"
        "Return a corrected postReadCheck with exactly 3 items.\n"
        "REQUIRED nesting: each item must be "
        '{"id","type","taughtPoint","primary":{...},"alternates":[{...}]}. '
        "Never put type payload fields on the item root.\n"
        "CRITICAL: every primary and every alternate MUST include a non-empty "
        '"explanation" of 1–2 coaching sentences that teach WHY the answer is '
        "correct, grounded in the lesson — especially for checkpoint_traffic_light "
        "and checkpoint_rank_priority. Do not omit explanation.\n"
        "For checkpoint_rank_priority: items[] must already be in the CORRECT "
        "top→bottom pedagogical order taught in the lesson (first = first step / "
        "highest priority). If the lesson states a sequence (e.g. name the friction, "
        "then invite confirmation, then ask for a next step), mirror that exact order.\n"
        "Alternates must be the SAME type and test a related but DISTINCT sub-point. "
        "Return ONLY valid JSON."
    )


async def generate_post_read_check_for_read(
    *,
    api_key: str,
    read_payload: Any,
    lesson_title: str,
    module_title: str,
    company_context: str = "",
    semaphore: Any = None,
) -> Tuple[Dict[str, Any], bool]:
    """
    LLM-generate a postReadCheck pack for one read.
    Returns (pack, from_placeholder).

    Retries up to ``MAX_POST_READ_CHECK_ATTEMPTS`` when explanations are missing
    or the pack fails validation (same spirit as Prompt A fact-check retries).
    Explanation salvage is only applied after all retries fail, and only to avoid
    dropping a lesson-grounded pack into the catalog placeholder.
    """
    from app.features.hatch_courses.ai_content_generator import _call_llm

    lesson_text = extract_read_lesson_text(read_payload)
    if not lesson_text.strip():
        return resolve_post_read_check_or_placeholder(
            None, context=f"{module_title}/{lesson_title}:empty lesson"
        )

    ctx = (company_context or "").strip()
    if len(ctx) > 2500:
        ctx = ctx[:2480] + "\n…[truncated]"

    axis_slots = pick_axis_slot_types(
        lesson_title=lesson_title or "",
        module_title=module_title or "",
    )

    user_prompt = render_prompt(
        "hatch/generation/post_read_check.j2",
        {
            "lesson_title": lesson_title or "Lesson",
            "module_title": module_title or "Module",
            "lesson_text": lesson_text,
            "company_context": ctx,
            "axis_slots": axis_slots,
        },
    ).strip()

    messages: List[Dict[str, str]] = [
        {
            "role": "system",
            "content": (
                "You write short sales-training comprehension checks as Hatch Coach. "
                "Return ONLY valid JSON matching the requested schema. "
                "Every primary and alternate MUST include a real explanation. "
                "Follow the FOR THIS PACK type portfolio (one RECALL + one STRUCTURE + "
                "one CLASSIFY type)."
            ),
        },
        {"role": "user", "content": user_prompt},
    ]

    last_raw: Any = None
    best_valid: Optional[Dict[str, Any]] = None
    try:
        for attempt in range(1, MAX_POST_READ_CHECK_ATTEMPTS + 1):
            raw = await _call_llm(
                api_key,
                messages,
                model="gpt-4o-mini",
                semaphore=semaphore,
                temperature=0.4 if attempt == 1 else 0.3,
            )
            last_raw = raw
            normalized = normalize_post_read_check(raw, allow_salvage=False)
            if normalized:
                best_valid = normalized
                if pack_covers_three_axes(normalized):
                    return normalized, False
                # Schema-valid but incomplete axes — retry once more, then keep it.
                if attempt >= MAX_POST_READ_CHECK_ATTEMPTS:
                    logger.warning(
                        "postReadCheck kept pack without full 3-axis coverage after %s "
                        "attempts (%s / %s)",
                        attempt,
                        module_title,
                        lesson_title,
                    )
                    return normalized, False

            gaps = explanation_gap_report(raw)
            if not gaps:
                gaps = [
                    "pack failed schema/payload validation "
                    "(nesting, options, zones, or type fields)"
                ]
            if normalized and not pack_covers_three_axes(normalized):
                prefs = ", ".join(axis_slots.get("preferred_types") or [])
                gaps = [
                    "TYPE PORTFOLIO: need one RECALL + one STRUCTURE + one CLASSIFY "
                    f"type (preferred for this pack: {prefs}). "
                    "Do not collapse to MCQ + true_false + fill_blank."
                ] + gaps
            logger.info(
                "postReadCheck attempt %s/%s failed for %s / %s: %s",
                attempt,
                MAX_POST_READ_CHECK_ATTEMPTS,
                module_title,
                lesson_title,
                "; ".join(gaps[:6]),
            )
            if attempt >= MAX_POST_READ_CHECK_ATTEMPTS:
                break
            messages = messages + [
                {
                    "role": "assistant",
                    "content": json.dumps(raw) if not isinstance(raw, str) else raw,
                },
                {
                    "role": "user",
                    "content": _repair_user_message(gaps, attempt + 1, axis_slots=axis_slots),
                },
            ]

        # Prefer any schema-valid pack we saw over placeholder / salvage.
        if best_valid is not None:
            logger.warning(
                "postReadCheck kept earlier schema-valid pack after %s attempts "
                "(%s / %s; three_axis=%s)",
                MAX_POST_READ_CHECK_ATTEMPTS,
                module_title,
                lesson_title,
                pack_covers_three_axes(best_valid),
            )
            return best_valid, False

        if last_raw is not None:
            salvaged = normalize_post_read_check(last_raw, allow_salvage=True)
            if salvaged:
                logger.warning(
                    "postReadCheck used explanation salvage after %s attempts (%s / %s)",
                    MAX_POST_READ_CHECK_ATTEMPTS,
                    module_title,
                    lesson_title,
                )
                return salvaged, False

        return resolve_post_read_check_or_placeholder(
            None, context=f"{module_title}/{lesson_title}:normalize failed"
        )
    except Exception as exc:
        logger.error(
            "postReadCheck generation failed for %s / %s: %s",
            module_title,
            lesson_title,
            exc,
        )
        return resolve_post_read_check_or_placeholder(
            None, context=f"{module_title}/{lesson_title}:llm error"
        )


async def attach_post_read_checks_to_screens(
    *,
    api_key: str,
    screens: Sequence[Tuple[int, str, Any, Any]],
    module_title: str,
    company_context: str = "",
    semaphore: Any = None,
) -> List[Tuple[int, str, Any, Any]]:
    """
    For each read screen tuple ``(idx, block_type, brief, payload)``, generate
    and merge ``postReadCheck``. Non-read screens pass through unchanged.
    """
    import asyncio

    read_jobs: List[Tuple[int, int, str, Any, Any]] = []
    # (job_pos, screen_idx_in_list, block_type, brief, payload)
    for list_i, (idx, block_type, brief, payload) in enumerate(screens):
        if is_read_block_type(str(block_type)):
            read_jobs.append((list_i, idx, str(block_type), brief, payload))

    if not read_jobs:
        return list(screens)

    async def _one(job: Tuple[int, int, str, Any, Any]):
        list_i, idx, block_type, brief, payload = job
        title = ""
        if isinstance(brief, dict):
            title = _str(brief.get("topic"))
        if not title:
            title = _str(_as_record(payload).get("title")) or block_type
        pack, from_ph = await generate_post_read_check_for_read(
            api_key=api_key,
            read_payload=payload,
            lesson_title=title,
            module_title=module_title,
            company_context=company_context,
            semaphore=semaphore,
        )
        merged = merge_post_read_check_into_payload(payload, pack)
        return list_i, idx, block_type, brief, merged, from_ph

    results = await asyncio.gather(*[_one(j) for j in read_jobs], return_exceptions=True)
    out = [list(s) for s in screens]
    placeholder_count = 0
    for result in results:
        if isinstance(result, Exception):
            logger.error("attach_post_read_checks job failed: %s", result)
            if strict_post_read_checks():
                raise result
            continue
        list_i, idx, block_type, brief, merged, from_ph = result
        if from_ph:
            placeholder_count += 1
        out[list_i] = (idx, block_type, brief, merged)

    logger.info(
        "[Phase 2a′] module=%r reads=%s placeholders=%s",
        module_title,
        len(read_jobs),
        placeholder_count,
    )
    return [(a, b, c, d) for a, b, c, d in out]
