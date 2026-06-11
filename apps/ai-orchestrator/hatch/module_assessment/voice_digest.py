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
        parts.append(f"Good: {content.get('goodExample', '')}")
        parts.append(f"Bad: {content.get('badExample', '')}")
    elif block_type == "read_company_mission_values":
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
        parts.append(str(content.get("scenarioBrief") or ""))
        qs = content.get("certificationQuestions")
        if isinstance(qs, list):
            parts.append("Certification questions: " + "; ".join(str(q) for q in qs[:6]))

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
