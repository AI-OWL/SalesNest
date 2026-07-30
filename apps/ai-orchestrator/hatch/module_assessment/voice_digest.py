"""Build voice-session curriculum digest from all module content blocks."""

from __future__ import annotations

import json
from typing import Any, List, Optional


def _summarize_block_content(block_type: str, content: Any) -> str:
    if not content:
        return ""
    if isinstance(content, str):
        try:
            content = json.loads(content)
        except json.JSONDecodeError:
            return content[:800]
    if not isinstance(content, dict):
        return str(content)[:500]

    parts: List[str] = []
    title = content.get("title")
    if isinstance(title, str) and title.strip():
        parts.append(f"Screen: {title.strip()}")

    if block_type == "read_company_who_we_are":
        for col in content.get("columns") or []:
            if not isinstance(col, dict):
                continue
            h = col.get("heading") or "Column"
            body = col.get("body") or ""
            parts.append(f"{h}: {str(body)[:400]}")
    elif block_type == "read_company_examples":
        cards = content.get("cards")
        if isinstance(cards, list):
            for card in cards[:4]:
                if not isinstance(card, dict):
                    continue
                topic = card.get("topic") or ""
                good = card.get("goodResponse") or ""
                bad = card.get("badResponse") or ""
                if good or bad:
                    parts.append(f"{topic}: Good — {str(good)[:200]}; Bad — {str(bad)[:200]}")
        else:
            parts.append(f"Good: {content.get('goodExample', '')}")
            parts.append(f"Bad: {content.get('badExample', '')}")
    elif block_type == "read_company_mission_values":
        body = content.get("body")
        if isinstance(body, str) and body.strip():
            parts.append(str(body)[:600])
        for sec in content.get("sections") or []:
            if isinstance(sec, dict):
                parts.append(f"{sec.get('heading', 'Section')}: {str(sec.get('body', ''))[:400]}")
    elif block_type == "quiz":
        parts.append(f"Quiz: {content.get('question', '')}")
    elif block_type in ("read", "read_personality_types"):
        for b in content.get("blocks") or []:
            if isinstance(b, dict) and b.get("type") == "paragraph":
                parts.append(str(b.get("content", ""))[:300])
    elif block_type == "module_assessment":
        qs = content.get("certificationQuestions")
        if isinstance(qs, list):
            parts.append("Certification questions: " + "; ".join(str(q) for q in qs[:6]))

    # ── role_impact blocks ──
    elif block_type in (
        "read_role_understanding",
        "read_role_business_impact",
    ):
        for col in content.get("columns") or []:
            if not isinstance(col, dict):
                continue
            h = col.get("heading") or "Column"
            body = col.get("body") or ""
            items = col.get("explainItems") or col.get("items") or []
            item_str = ", ".join(str(i) for i in items[:6]) if items else ""
            line = f"{h}: {str(body)[:300]}"
            if item_str:
                line += f" ({item_str})"
            parts.append(line)
    elif block_type == "read_role_examples":
        for card in (content.get("cards") or [])[:4]:
            if not isinstance(card, dict):
                continue
            topic = card.get("topic") or ""
            good = card.get("goodResponse") or ""
            bad = card.get("badResponse") or ""
            if good or bad:
                parts.append(f"{topic}: Good — {str(good)[:200]}; Bad — {str(bad)[:200]}")
    elif block_type == "read_role_performance":
        body = content.get("body")
        if isinstance(body, str) and body.strip():
            parts.append(str(body)[:400])
        for sec in content.get("sections") or []:
            if isinstance(sec, dict):
                parts.append(f"{sec.get('heading', 'Section')}: {str(sec.get('body', ''))[:300]}")
    elif block_type == "read_role_kpi_examples":
        for card in (content.get("cards") or [])[:4]:
            if not isinstance(card, dict):
                continue
            topic = card.get("topic") or ""
            good = card.get("goodResponse") or ""
            if good:
                parts.append(f"KPI {topic}: {str(good)[:200]}")

    # ── icp_understanding blocks ──
    elif block_type == "read_icp_prospect":
        for col in content.get("columns") or []:
            if not isinstance(col, dict):
                continue
            h = col.get("heading") or "Column"
            body = col.get("body") or ""
            parts.append(f"{h}: {str(body)[:300]}")
    elif block_type == "read_icp_examples":
        for card in (content.get("cards") or [])[:4]:
            if not isinstance(card, dict):
                continue
            topic = card.get("topic") or ""
            good = card.get("goodResponse") or ""
            bad = card.get("badResponse") or ""
            if good or bad:
                parts.append(f"{topic}: Good — {str(good)[:200]}; Bad — {str(bad)[:200]}")
    elif block_type in ("read_icp_pain", "read_icp_motivations"):
        body = content.get("body")
        if isinstance(body, str) and body.strip():
            parts.append(str(body)[:400])
        items = content.get("learningContentItems")
        if isinstance(items, list) and items:
            parts.append("Key topics: " + ", ".join(str(i) for i in items[:8]))
    elif block_type in ("read_icp_emotions", "read_icp_communication"):
        for sec in content.get("sections") or []:
            if isinstance(sec, dict):
                parts.append(f"{sec.get('heading', 'Section')}: {str(sec.get('body', ''))[:300]}")
    elif block_type in (
        "read_icp_pain_examples",
        "read_icp_motivation_examples",
    ):
        for card in (content.get("cards") or [])[:4]:
            if not isinstance(card, dict):
                continue
            topic = card.get("topic") or ""
            good = card.get("goodResponse") or ""
            if good:
                parts.append(f"{topic}: {str(good)[:200]}")

    # ── pitch blocks ──
    elif block_type == "read_pitch_structure":
        for col in content.get("columns") or []:
            if not isinstance(col, dict):
                continue
            h = col.get("heading") or "Column"
            body = col.get("body") or ""
            items = col.get("items") or []
            item_str = ", ".join(str(i) for i in items[:6]) if items else ""
            line = f"{h}: {str(body)[:300]}"
            if item_str:
                line += f" ({item_str})"
            parts.append(line)
    elif block_type in ("read_pitch_examples", "read_pitch_delivery_examples", "read_pitch_customer_examples"):
        for card in (content.get("cards") or [])[:4]:
            if not isinstance(card, dict):
                continue
            topic = card.get("topic") or ""
            good = card.get("goodResponse") or ""
            bad = card.get("badResponse") or ""
            if good or bad:
                parts.append(f"{topic}: Good — {str(good)[:200]}; Bad — {str(bad)[:200]}")
    elif block_type in ("read_pitch_delivery", "read_pitch_customer_focus"):
        body = content.get("body")
        if isinstance(body, str) and body.strip():
            parts.append(str(body)[:400])
        for sec in content.get("sections") or []:
            if isinstance(sec, dict):
                parts.append(f"{sec.get('heading', 'Section')}: {str(sec.get('body', ''))[:300]}")

    # ── generic sections/columns fallback for template modules ──
    elif block_type.startswith("read_"):
        for col in content.get("columns") or []:
            if not isinstance(col, dict):
                continue
            h = col.get("heading") or "Column"
            body = col.get("body") or ""
            parts.append(f"{h}: {str(body)[:300]}")
        for sec in content.get("sections") or []:
            if isinstance(sec, dict):
                parts.append(f"{sec.get('heading', 'Section')}: {str(sec.get('body', ''))[:300]}")
        body = content.get("body")
        if isinstance(body, str) and body.strip():
            parts.append(str(body)[:400])
        items = content.get("learningContentItems")
        if isinstance(items, list) and items:
            parts.append("Key topics: " + ", ".join(str(i) for i in items[:8]))

    return "\n".join(p for p in parts if p.strip())[:2000]


def build_module_lesson_digest(blocks: List[Any]) -> str:
    """
    Concatenate summaries from module blocks in order (for voice bot grounding).
    """
    lines: List[str] = []
    for block in sorted(blocks, key=lambda b: getattr(b, "order_index", 0) or 0):
        bt = getattr(block, "block_type", None) or ""
        raw = getattr(block, "content", None)
        summary = _summarize_block_content(str(bt), raw)
        if summary:
            lines.append(f"[{bt}]\n{summary}")
    return "\n\n".join(lines)[:12_000]
