"""Vision + LLM upload analysis: product relevance, per-photo angle/quality, grounded hotspots."""

from __future__ import annotations

import base64
import io
import logging
from typing import Any, Dict, List, Sequence

from pydantic import BaseModel

from .analysis import relevant_excerpt

logger = logging.getLogger(__name__)

MAX_VISION_IMAGES = 16
_THUMB_PX = 768


class _ViewLabel(BaseModel):
    index: int
    angle: str
    quality: float
    subject_visible: bool
    blurry: bool
    note: str


class _HotspotSuggestion(BaseModel):
    label: str
    body: str
    source: str
    image_index: int


class _VisionReport(BaseModel):
    is_product_related: bool
    subject: str
    subject_category: str
    views: List[_ViewLabel]
    hotspots: List[_HotspotSuggestion]
    reasoning: str


_SYSTEM = """You analyze training material uploaded by a sales team admin.
Decide whether it is about a PHYSICAL product or space a rep must show or explain
(car, furniture, equipment, device, property). Policies, processes, pricing rules
and soft skills are NOT product-related.

For each photo (numbered from 0 in the order given) report:
- angle: one of front, front_left, left, rear_left, rear, rear_right, right, front_right,
  top, interior, detail, unknown — relative to the product's own front.
- quality: 0..1 (sharpness, lighting, product fills the frame, no heavy occlusion).
- subject_visible, blurry, note (short; e.g. "reflections on hood").

Then propose up to 8 hotspots: physical features a rep should point at, each with a
short label, a 1–3 sentence body for a rep, and `source`: a VERBATIM quote (12+ words)
copied from SOURCE DOCUMENTS that supports the body. If no quote supports a feature, do
not include it. Never invent specs, numbers, or claims. image_index = the photo that
shows the feature best, or -1.

subject_category: vehicle | furniture | equipment | device | property | other | none."""


def _thumb_data_url(data: bytes) -> str:
    """Downscale to keep vision tokens low; falls back to the original bytes."""
    try:
        from PIL import Image

        with Image.open(io.BytesIO(data)) as img:
            img = img.convert("RGB")
            img.thumbnail((_THUMB_PX, _THUMB_PX))
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=82)
            data = buf.getvalue()
    except Exception:
        logger.debug("thumbnail failed; sending original image", exc_info=True)
    return "data:image/jpeg;base64," + base64.b64encode(data).decode("ascii")


async def analyze_upload(
    *,
    title: str,
    kind: str,
    source_text: str,
    images: Sequence[bytes],
) -> Dict[str, Any]:
    """Raw report dict (``is_product_related, subject, subject_category, views, hotspots``).

    Raises on LLM failure; the caller decides the fallback.
    """
    from app.features.hatch_ai.llm import openai_chat_json, openai_vision_json

    excerpt = relevant_excerpt(source_text, f"{title} features specifications parts")
    user = (
        f"ASSET TITLE: {title}\nASSET KIND (admin-chosen): {kind}\n"
        f"PHOTOS ATTACHED: {min(len(images), MAX_VISION_IMAGES)}\n\n"
        f"SOURCE DOCUMENTS:\n{excerpt or '(none uploaded)'}"
    )
    if images:
        report = await openai_vision_json(
            _SYSTEM,
            user,
            [_thumb_data_url(b) for b in images[:MAX_VISION_IMAGES]],
            schema_model=_VisionReport,
            schema_name="visual_asset_report",
        )
    else:
        report = await openai_chat_json(
            _SYSTEM,
            user,
            schema_model=_VisionReport,
            schema_name="visual_asset_report",
        )
    hotspots = []
    for h in report.get("hotspots") or []:
        idx = h.get("image_index")
        hotspots.append(
            {
                "label": h.get("label"),
                "body": h.get("body"),
                "source": h.get("source"),
                "imageIndex": idx if isinstance(idx, int) and 0 <= idx < len(images) else None,
            }
        )
    report["hotspots"] = hotspots
    return report
