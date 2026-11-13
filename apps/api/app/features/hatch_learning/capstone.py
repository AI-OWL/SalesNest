"""
Hatch capstone voice exam — curriculum digest + eligibility.

The voice agent receives `hatch_curriculum_digest` in training session metadata (compat WS).
"""

from __future__ import annotations

import json
import re
from typing import Any

# Default bar for new capstone sessions. Stored session metadata is not rewritten.
from app.features.hatch_learning.scoring import MIN_PASS_PERCENT

DEFAULT_CAPSTONE_PASS_SCORE = MIN_PASS_PERCENT
_MAX_DIGEST_CHARS = 12_000


def _walk_extract_text(obj: Any, out: list[str], depth: int = 0) -> None:
    if depth > 24:
        return
    if obj is None:
        return
    if isinstance(obj, str):
        s = obj.strip()
        if len(s) >= 2 and not s.startswith("http"):
            out.append(s)
        return
    if isinstance(obj, (int, float, bool)):
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            if str(k).lower() in ("id", "uuid", "imageurl", "image_url", "src", "href"):
                continue
            _walk_extract_text(v, out, depth + 1)
        return
    if isinstance(obj, (list, tuple)):
        for item in obj:
            _walk_extract_text(item, out, depth + 1)


def build_curriculum_digest_from_modules(modules: list[Any]) -> str:
    """Flatten module titles + block content into a single reference string."""
    parts: list[str] = []
    for m in sorted(modules, key=lambda x: getattr(x, "order_index", 0) or 0):
        title = getattr(m, "title", None) or ""
        if title:
            parts.append(f"## Module: {title}")
        desc = (getattr(m, "description", None) or "").strip()
        if desc:
            parts.append(desc)
        blocks = getattr(m, "content_blocks", None) or []
        for b in sorted(blocks, key=lambda x: getattr(x, "order_index", 0) or 0):
            bt = getattr(b, "title", None) or ""
            if bt:
                parts.append(f"### Block: {bt}")
            raw = getattr(b, "content", None)
            if raw is None:
                continue
            if isinstance(raw, str):
                try:
                    raw = json.loads(raw)
                except json.JSONDecodeError:
                    pass
            chunk: list[str] = []
            _walk_extract_text(raw, chunk)
            if chunk:
                parts.append("\n".join(chunk[:400]))  # cap per block

    text = "\n\n".join(parts)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(text) > _MAX_DIGEST_CHARS:
        text = text[:_MAX_DIGEST_CHARS] + "\n\n[… curriculum truncated for context window …]"
    return text
