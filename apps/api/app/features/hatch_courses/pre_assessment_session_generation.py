"""
Feature 2 — module-level pre-assessment sequential checkpoint session (Phase 2b).

Generates a 5–7 item ``SequentialCheckpointSession`` grounded in
``condense_module_taught_points``, using the same three-axis type portfolio as
Feature 1 post-read checks. Persisted as a trailing ``knowledge_check`` block
immediately before ``module_assessment``.
"""

from __future__ import annotations

import hashlib
import json
import logging
from typing import Any, Dict, List, Optional, Sequence, Tuple

from app.features.hatch_courses.post_read_check_generation import (
    ALLOWED_CHECKPOINT_TYPES,
    _AXIS_CLASSIFY,
    _AXIS_RECALL,
    _AXIS_STRUCTURE,
    _as_list,
    _as_record,
    _coerce_item_primary,
    _normalize_variant,
    _str,
    _variant_has_explanation,
    explanation_gap_report,
    pack_covers_three_axes,
    pack_has_salvage_explanation,
)
from app.prompts.loader import render_prompt

logger = logging.getLogger(__name__)

PRE_ASSESSMENT_SESSION_MIN_ITEMS = 5
PRE_ASSESSMENT_SESSION_MAX_ITEMS = 7
MAX_PRE_ASSESSMENT_SESSION_ATTEMPTS = 3


def pick_pre_assessment_item_count(*, module_title: str = "") -> int:
    """Deterministic item count in [5, 7] from module title."""
    digest = hashlib.md5(f"kc-count|{module_title}".encode("utf-8")).hexdigest()
    seed = int(digest[:8], 16)
    return PRE_ASSESSMENT_SESSION_MIN_ITEMS + (
        seed % (PRE_ASSESSMENT_SESSION_MAX_ITEMS - PRE_ASSESSMENT_SESSION_MIN_ITEMS + 1)
    )


def pick_module_session_types(
    item_count: int,
    *,
    module_title: str = "",
) -> List[str]:
    """
    Prefer ``item_count`` distinct types covering all three axes.

    Starts from rotated per-module axis preferences, then fills remaining slots
    round-robin across axes without repeating a type when possible.
    """
    n = max(
        PRE_ASSESSMENT_SESSION_MIN_ITEMS,
        min(PRE_ASSESSMENT_SESSION_MAX_ITEMS, int(item_count or 5)),
    )
    digest = hashlib.md5(f"kc-types|{module_title}".encode("utf-8")).hexdigest()
    seed = int(digest[:8], 16)

    recall = _AXIS_RECALL[seed % len(_AXIS_RECALL)]
    structure = _AXIS_STRUCTURE[(seed // 4) % len(_AXIS_STRUCTURE)]
    classify = _AXIS_CLASSIFY[(seed // 12) % len(_AXIS_CLASSIFY)]
    preferred = [recall, structure, classify]

    used = set(preferred)
    axes = [
        list(_AXIS_RECALL),
        list(_AXIS_STRUCTURE),
        list(_AXIS_CLASSIFY),
    ]
    # Rotate each axis list from a different offset so extras diversify.
    for i, axis in enumerate(axes):
        offset = (seed // (3 + i * 5)) % len(axis)
        axes[i] = axis[offset:] + axis[:offset]

    out = list(preferred)
    axis_i = 0
    guard = 0
    while len(out) < n and guard < 40:
        guard += 1
        axis = axes[axis_i % 3]
        axis_i += 1
        added = False
        for t in axis:
            if t not in used:
                out.append(t)
                used.add(t)
                added = True
                break
        if not added:
            # All types in this axis used — allow a repeat from the axis only if needed.
            out.append(axis[0])
    return out[:n]


def validate_pre_assessment_session(
    value: Any,
    *,
    min_items: int = PRE_ASSESSMENT_SESSION_MIN_ITEMS,
    max_items: int = PRE_ASSESSMENT_SESSION_MAX_ITEMS,
) -> Tuple[bool, str]:
    """Return (ok, reason) for a Feature 2 session pack."""
    if not isinstance(value, dict):
        return False, "knowledge_check session must be an object"
    if value.get("version") != 1:
        return False, "version must be 1"
    items = value.get("items")
    if not isinstance(items, list):
        return False, "items must be a list"
    if not (min_items <= len(items) <= max_items):
        return False, f"items must be length {min_items}–{max_items} (got {len(items)})"

    from app.features.hatch_courses.ai_content_generator import _checkpoint_payload_valid

    seen_types = set()
    for i, item in enumerate(items):
        row = _as_record(item)
        itype = _str(row.get("type"))
        if itype not in ALLOWED_CHECKPOINT_TYPES:
            return False, f"items[{i}].type invalid: {itype}"
        seen_types.add(itype)
        if not _str(row.get("taughtPoint") or row.get("taught_point")):
            return False, f"items[{i}].taughtPoint required"
        primary = _as_record(_coerce_item_primary(row))
        if not primary or not _checkpoint_payload_valid(itype, primary):
            return False, f"items[{i}].primary invalid for {itype}"
        if not _variant_has_explanation(primary):
            return False, f"items[{i}].primary.explanation required"
        alts = [_as_record(a) for a in _as_list(row.get("alternates"))]
        alts = [a for a in alts if a]
        if not alts:
            return False, f"items[{i}].alternates must be non-empty"
        for j, alt in enumerate(alts):
            if not _checkpoint_payload_valid(itype, alt):
                return False, f"items[{i}].alternates[{j}] invalid"
            if not _variant_has_explanation(alt):
                return False, f"items[{i}].alternates[{j}].explanation required"
    if not pack_covers_three_axes({"items": items}):
        return False, "session must cover RECALL + STRUCTURE + CLASSIFY axes"
    return True, ""


def normalize_pre_assessment_session(
    raw: Any,
    *,
    allow_salvage: bool = False,
    expected_count: Optional[int] = None,
) -> Optional[Dict[str, Any]]:
    """Normalize LLM output into a validated knowledge_check payload."""
    data = raw
    if isinstance(raw, dict) and isinstance(raw.get("knowledgeCheck"), dict):
        data = raw["knowledgeCheck"]
    if isinstance(raw, dict) and isinstance(raw.get("postReadCheck"), dict):
        # Tolerate models that reuse the Feature 1 wrapper key.
        data = raw["postReadCheck"]
    if not isinstance(data, dict):
        return None

    min_n = PRE_ASSESSMENT_SESSION_MIN_ITEMS
    max_n = PRE_ASSESSMENT_SESSION_MAX_ITEMS
    if expected_count is not None:
        min_n = max_n = int(expected_count)

    items_in = _as_list(data.get("items"))
    items_out: List[Dict[str, Any]] = []
    from app.features.hatch_courses.ai_content_generator import _checkpoint_payload_valid

    for i, item in enumerate(items_in[: max(max_n + 2, PRE_ASSESSMENT_SESSION_MAX_ITEMS)]):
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
        if not taught or not primary or not _checkpoint_payload_valid(itype, primary):
            # Drop broken items rather than failing the whole 5–7 pack.
            continue
        if not _variant_has_explanation(primary):
            continue
        alts = [
            _normalize_variant(
                a, taught_point=taught, allow_salvage=allow_salvage, block_type=itype
            )
            for a in _as_list(row.get("alternates"))
        ]
        alts = [
            a
            for a in alts
            if a
            and _checkpoint_payload_valid(itype, a)
            and _variant_has_explanation(a)
        ]
        if not alts:
            alt = dict(primary)
            tip = taught or "a related taught point from this module"
            base_expl = _str(alt.get("explanation"))
            alt["explanation"] = (
                f"{base_expl} (Also check: {tip} from a different angle.)".strip()
            )
            if "reveal" in alt:
                alt["reveal"] = alt["explanation"]
            alts = [alt]
        items_out.append(
            {
                "id": _str(row.get("id")) or f"kc-{len(items_out) + 1}",
                "type": itype,
                "taughtPoint": taught,
                "primary": primary,
                "alternates": alts,
            }
        )
        if len(items_out) >= PRE_ASSESSMENT_SESSION_MAX_ITEMS:
            break

    pack: Dict[str, Any] = {
        "version": 1,
        "title": _str(data.get("title")) or "Knowledge check",
        "items": items_out,
    }
    # Prefer exact expected count when possible; otherwise accept any valid 5–7 pack.
    ok, reason = validate_pre_assessment_session(pack)
    if not ok and expected_count is not None:
        # Keep a near-miss length if still in band after dropping bad items.
        logger.info(
            "normalize_pre_assessment_session soft-fail expected=%s: %s",
            expected_count,
            reason,
        )
    if not ok:
        logger.info("normalize_pre_assessment_session rejected: %s", reason)
        return None
    if not allow_salvage and pack_has_salvage_explanation(pack):
        logger.info("normalize_pre_assessment_session rejected: salvage explanation")
        return None
    return pack


def build_placeholder_pre_assessment_session(
    *,
    item_count: int = 5,
    module_title: str = "",
) -> Dict[str, Any]:
    """Catalog placeholder session covering three axes (never silent skip)."""
    from app.features.hatch_courses.post_read_check_generation import (
        catalog_example_variant,
    )

    n = max(PRE_ASSESSMENT_SESSION_MIN_ITEMS, min(PRE_ASSESSMENT_SESSION_MAX_ITEMS, item_count))
    types = pick_module_session_types(n, module_title=module_title or "placeholder")
    items: List[Dict[str, Any]] = []
    for i, t in enumerate(types):
        primary = catalog_example_variant(t)
        alt = dict(catalog_example_variant(t))
        alt["explanation"] = (
            "Placeholder — replace with module-specific checks. "
            f"(related take {i + 2})"
        )
        if "reveal" in alt:
            alt["reveal"] = alt["explanation"]
        items.append(
            {
                "id": f"kc-placeholder-{i + 1}",
                "type": t,
                "taughtPoint": "Placeholder — replace with module-specific checks",
                "primary": primary,
                "alternates": [alt],
            }
        )
    return {
        "version": 1,
        "title": "Knowledge check",
        "items": items,
    }


async def generate_pre_assessment_session_for_module(
    *,
    api_key: str,
    taught_points: Sequence[str],
    module_title: str,
    company_context: str = "",
    semaphore: Any = None,
) -> Tuple[Dict[str, Any], bool]:
    """
    LLM-generate a Feature 2 knowledge_check session for one module.
    Returns (pack, from_placeholder).
    """
    pack, from_ph, _reason = await generate_pre_assessment_session_for_module_detailed(
        api_key=api_key,
        taught_points=taught_points,
        module_title=module_title,
        company_context=company_context,
        semaphore=semaphore,
    )
    return pack, from_ph


async def generate_pre_assessment_session_for_module_detailed(
    *,
    api_key: str,
    taught_points: Sequence[str],
    module_title: str,
    company_context: str = "",
    semaphore: Any = None,
) -> Tuple[Dict[str, Any], bool, str]:
    """
    Same as ``generate_pre_assessment_session_for_module`` plus a short
    ``fail_reason`` when ``from_placeholder`` is True (empty string on success).
    """
    from app.features.hatch_courses.ai_content_generator import _call_llm

    points = [str(p).strip() for p in (taught_points or []) if str(p).strip()]
    if not points:
        pack = build_placeholder_pre_assessment_session(
            item_count=5, module_title=module_title
        )
        return pack, True, "empty_taught_points"

    item_count = pick_pre_assessment_item_count(module_title=module_title or "")
    preferred = pick_module_session_types(item_count, module_title=module_title or "")

    ctx = (company_context or "").strip()
    if len(ctx) > 2500:
        ctx = ctx[:2480] + "\n…[truncated]"

    user_prompt = render_prompt(
        "hatch/generation/pre_assessment_session.j2",
        {
            "module_title": module_title or "Module",
            "taught_points": points[:28],
            "company_context": ctx,
            "item_count": item_count,
            "preferred_types": preferred,
        },
    ).strip()

    messages: List[Dict[str, str]] = [
        {
            "role": "system",
            "content": (
                "You write short sales-training knowledge checks as Hatch Coach. "
                "Return ONLY valid JSON for a sequential mixed-type session. "
                "Every primary and alternate MUST include a real explanation. "
                "Cover RECALL + STRUCTURE + CLASSIFY axes."
            ),
        },
        {"role": "user", "content": user_prompt},
    ]

    last_raw: Any = None
    best_valid: Optional[Dict[str, Any]] = None
    last_gaps: List[str] = []
    try:
        for attempt in range(1, MAX_PRE_ASSESSMENT_SESSION_ATTEMPTS + 1):
            raw = await _call_llm(
                api_key,
                messages,
                model="gpt-4o-mini",
                semaphore=semaphore,
                temperature=0.4 if attempt == 1 else 0.3,
            )
            last_raw = raw
            normalized = normalize_pre_assessment_session(
                raw, allow_salvage=False, expected_count=item_count
            )
            if normalized and pack_covers_three_axes(normalized):
                return normalized, False, ""
            if normalized:
                best_valid = normalized
                if attempt >= MAX_PRE_ASSESSMENT_SESSION_ATTEMPTS:
                    return normalized, False, ""

            gaps = explanation_gap_report(raw)
            if not gaps:
                # Surface normalize reject reason when possible.
                probe = normalize_pre_assessment_session(
                    raw, allow_salvage=True, expected_count=None
                )
                if probe is None:
                    gaps = ["pack failed schema/payload/axis validation"]
                else:
                    gaps = ["pack failed axis coverage or exact item-count match"]
            if normalized and not pack_covers_three_axes(normalized):
                gaps = [
                    "TYPE PORTFOLIO: need RECALL + STRUCTURE + CLASSIFY coverage "
                    f"(preferred: {', '.join(preferred)})"
                ] + gaps
            last_gaps = gaps
            logger.info(
                "knowledge_check attempt %s/%s failed for %s: %s",
                attempt,
                MAX_PRE_ASSESSMENT_SESSION_ATTEMPTS,
                module_title,
                "; ".join(gaps[:6]),
            )
            if attempt >= MAX_PRE_ASSESSMENT_SESSION_ATTEMPTS:
                break
            messages = messages + [
                {
                    "role": "assistant",
                    "content": json.dumps(raw) if not isinstance(raw, str) else raw,
                },
                {
                    "role": "user",
                    "content": (
                        f"Attempt {attempt + 1} failed:\n"
                        + "\n".join(f"- {g}" for g in gaps[:10])
                        + f"\n\nReturn a corrected session with exactly {item_count} items, "
                        "covering all three axes. Return ONLY valid JSON."
                    ),
                },
            ]

        if best_valid is not None:
            return best_valid, False, ""
        if last_raw is not None:
            salvaged = normalize_pre_assessment_session(last_raw, allow_salvage=True)
            if salvaged:
                logger.warning(
                    "knowledge_check used salvage after retries (%s)", module_title
                )
                return salvaged, False, ""
    except Exception as exc:
        logger.error("knowledge_check generation failed for %s: %s", module_title, exc)
        pack = build_placeholder_pre_assessment_session(
            item_count=item_count, module_title=module_title
        )
        return pack, True, f"llm_exception:{type(exc).__name__}:{exc}"

    pack = build_placeholder_pre_assessment_session(
        item_count=item_count, module_title=module_title
    )
    reason = "normalize_failed_after_retries"
    if last_gaps:
        reason = f"normalize_failed:{'; '.join(last_gaps[:3])}"
    return pack, True, reason
