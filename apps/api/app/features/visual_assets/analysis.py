"""
Pure helpers for visual assets (no LLM, no DB, no network).

- Coverage / gap report from per-image vision labels → is 3D viable, what is missing.
- File signatures (GLB / .splat).
- Hotspot normalization with grounding against the uploaded source documents.
- Lesson attachment: pick relevant hotspots and write ``core_knowledge.visual``.
"""

from __future__ import annotations

import re
import struct
from typing import Any, Dict, Iterable, List, Optional, Sequence

from app.features.hatch_courses.lesson_sequence import (
    LESSON_SEQUENCE_BLOCK,
    content_terms,
    quote_is_grounded,
)

AZIMUTH_ANGLES: tuple[str, ...] = (
    "front",
    "front_left",
    "left",
    "rear_left",
    "rear",
    "rear_right",
    "right",
    "front_right",
)
EXTRA_ANGLES: tuple[str, ...] = ("top", "interior", "detail")
ALL_ANGLES = frozenset(AZIMUTH_ANGLES + EXTRA_ANGLES)

# Multi-view mesh (TRELLIS.2-style) needs the object seen from most sides.
MESH_MIN_VIEWS = 8
MESH_MIN_AZIMUTH = 5
TARGET_VIEWS = 12
# Gaussian splatting needs dense overlap; a walkaround video is the easy way.
SPLAT_MIN_VIEWS = 20
MIN_VIEW_QUALITY = 0.5
MAX_HOTSPOTS = 10
LESSON_HOTSPOT_CAP = 8

VISUAL_TYPE = "interactive_3d"
VIABILITY_3D = frozenset({"multi_view_mesh", "splat"})

_ANGLE_ALIASES = {
    "front_three_quarter": "front_left",
    "three_quarter": "front_left",
    "back": "rear",
    "back_left": "rear_left",
    "back_right": "rear_right",
    "side": "left",
    "left_side": "left",
    "right_side": "right",
    "overhead": "top",
    "above": "top",
    "inside": "interior",
    "close_up": "detail",
    "closeup": "detail",
}

_NON_SLUG = re.compile(r"[^a-z0-9]+")
_PARA_SPLIT = re.compile(r"\n\s*\n+")


def _str(value: Any) -> str:
    return str(value or "").strip()


def _as_list(value: Any) -> List[Any]:
    return value if isinstance(value, list) else []


def _as_dict(value: Any) -> Dict[str, Any]:
    return value if isinstance(value, dict) else {}


def normalize_angle(raw: Any) -> str:
    a = _NON_SLUG.sub("_", _str(raw).lower()).strip("_")
    a = _ANGLE_ALIASES.get(a, a)
    return a if a in ALL_ANGLES else "unknown"


def _clamp01(value: Any) -> float:
    try:
        f = float(value)
    except (TypeError, ValueError):
        return 0.0
    return max(0.0, min(1.0, f))


def normalize_views(raw: Any) -> List[Dict[str, Any]]:
    """Coerce vision output to ``{index, angle, quality, subject_visible, blurry, note}``."""
    out: List[Dict[str, Any]] = []
    for i, item in enumerate(_as_list(raw)):
        v = _as_dict(item)
        try:
            index = int(v.get("index", i))
        except (TypeError, ValueError):
            index = i
        out.append(
            {
                "index": index,
                "angle": normalize_angle(v.get("angle")),
                "quality": round(_clamp01(v.get("quality")), 2),
                "subject_visible": v.get("subject_visible") is not False,
                "blurry": v.get("blurry") is True,
                "note": _str(v.get("note"))[:200],
            }
        )
    return out


def usable_views(views: Sequence[Dict[str, Any]]) -> List[Dict[str, Any]]:
    return [
        v
        for v in views
        if v.get("subject_visible")
        and not v.get("blurry")
        and float(v.get("quality") or 0) >= MIN_VIEW_QUALITY
    ]


def _human_angle(angle: str) -> str:
    return angle.replace("_", "-")


def coverage_report(
    views: Sequence[Dict[str, Any]],
    *,
    image_count: int,
    video_count: int = 0,
    kind: str = "product",
    is_product_related: bool = True,
    has_uploaded_model: bool = False,
) -> Dict[str, Any]:
    """Decide whether 3D is viable and what to capture next.

    ``viability``: ``uploaded_model`` | ``multi_view_mesh`` | ``splat`` |
    ``single_image_preview`` | ``insufficient`` | ``not_applicable``.
    """
    usable = usable_views(views)
    covered = sorted(
        {v["angle"] for v in usable if v["angle"] in ALL_ANGLES},
        key=lambda a: (AZIMUTH_ANGLES + EXTRA_ANGLES).index(a),
    )
    azimuth_covered = [a for a in AZIMUTH_ANGLES if a in covered]
    missing = [a for a in AZIMUTH_ANGLES if a not in covered]
    optional_missing = [a for a in ("top", "interior") if a not in covered]
    n = len(usable)
    base = {
        "image_count": int(image_count),
        "usable_count": n,
        "video_count": int(video_count),
        "covered_angles": covered,
        "missing_angles": missing,
        "optional_angles": optional_missing,
    }

    def result(viability: str, pipeline: Optional[str], recommendation: str) -> Dict[str, Any]:
        return {
            **base,
            "viability": viability,
            "recommended_pipeline": pipeline,
            "use_3d": viability in VIABILITY_3D or viability == "uploaded_model",
            "recommendation": recommendation,
        }

    if has_uploaded_model:
        return result("uploaded_model", None, "A 3D model was uploaded. It will be used as-is.")
    if kind != "scene" and not is_product_related:
        return result(
            "not_applicable",
            None,
            "This material isn't about a physical product, so lessons will use structured "
            "text and practice instead of 3D.",
        )

    missing_txt = ", ".join(_human_angle(a) for a in missing[:6])
    if kind == "scene":
        if video_count or n >= SPLAT_MIN_VIEWS:
            return result(
                "splat",
                "splatfacto",
                "Enough capture for a walk-through scene (Gaussian splatting).",
            )
        return result(
            "insufficient",
            None,
            f"Add a slow 30–90 second walkaround video, or {SPLAT_MIN_VIEWS - n}+ more "
            "overlapping photos taken while moving around the space.",
        )

    if video_count and n < MESH_MIN_VIEWS:
        return result(
            "splat",
            "splatfacto",
            "The walkaround video is enough for a photoreal rotatable model."
            + (f" Photos of the {missing_txt} would improve detail." if missing else ""),
        )
    if n >= MESH_MIN_VIEWS and len(azimuth_covered) >= MESH_MIN_AZIMUTH:
        tail = (
            f" Optional: add {', '.join(optional_missing)} shots for a fuller model."
            if optional_missing
            else ""
        )
        if missing:
            tail = f" Shots from the {missing_txt} would close the remaining gaps." + tail
        return result("multi_view_mesh", "trellis2", "Sufficient for an exterior model." + tail)
    if n >= 1:
        need_low = max(MESH_MIN_VIEWS - n, len(missing), 1)
        need_high = max(TARGET_VIEWS - n, need_low)
        angles = f" from the {missing_txt}" if missing else " from different angles"
        return result(
            "single_image_preview",
            "triposr",
            f"Add {need_low}–{need_high} more photos{angles}. With what's here, only a rough "
            "preview is possible; labeled photos are the safer choice.",
        )
    if image_count:
        return result(
            "insufficient",
            None,
            "The photos are blurry or don't show the product clearly. Retake them in good "
            f"light, filling the frame, and add {MESH_MIN_VIEWS}–{TARGET_VIEWS} views.",
        )
    return result(
        "insufficient",
        None,
        f"Upload {MESH_MIN_VIEWS}–{TARGET_VIEWS} photos from different angles or a short "
        "walkaround video to build a 3D model.",
    )


def pick_views(views: Sequence[Dict[str, Any]], limit: int) -> List[int]:
    """Indices of the best usable views: one per angle first, then by quality."""
    usable = sorted(usable_views(views), key=lambda v: -float(v.get("quality") or 0))
    chosen: List[int] = []
    seen_angles: set[str] = set()
    for v in usable:
        if v["angle"] not in seen_angles:
            seen_angles.add(v["angle"])
            chosen.append(int(v["index"]))
    for v in usable:
        if int(v["index"]) not in chosen:
            chosen.append(int(v["index"]))
    return chosen[: max(0, limit)]


# ---------------------------------------------------------------------------
# File signatures + GLB inspection
# ---------------------------------------------------------------------------

_GLB_MAGIC = 0x46546C67  # "glTF"
_GLB_JSON_CHUNK = 0x4E4F534A  # "JSON"
# antimatter15 .splat rows: position 12B + scale 12B + rgba 4B + rotation 4B.
SPLAT_ROW_BYTES = 32


def glb_ok(data: bytes) -> bool:
    if len(data) < 20:
        return False
    magic, version, length = struct.unpack_from("<III", data, 0)
    return magic == _GLB_MAGIC and version == 2 and length <= len(data)


def splat_ok(data: bytes) -> bool:
    return len(data) >= SPLAT_ROW_BYTES * 100 and len(data) % SPLAT_ROW_BYTES == 0


# ---------------------------------------------------------------------------
# Source excerpt + hotspots (grounding)
# ---------------------------------------------------------------------------


def relevant_excerpt(text: str, query: str, *, max_chars: int = 12000) -> str:
    """Most query-relevant paragraphs of a long document, in original order."""
    text = (text or "").strip()
    if len(text) <= max_chars:
        return text
    q = content_terms(query)
    paras = [p.strip() for p in _PARA_SPLIT.split(text) if p.strip()]
    scored = sorted(
        range(len(paras)),
        key=lambda i: (-len(content_terms(paras[i]) & q), i),
    )
    keep: set[int] = set()
    used = 0
    for i in scored:
        if used + len(paras[i]) > max_chars:
            continue
        keep.add(i)
        used += len(paras[i]) + 2
    return "\n\n".join(paras[i] for i in sorted(keep))[:max_chars]


def _slug(text: str) -> str:
    return _NON_SLUG.sub("-", text.lower()).strip("-")[:40] or "spot"


def _position(value: Any) -> Optional[List[float]]:
    vals = _as_list(value)
    if len(vals) != 3:
        return None
    try:
        return [round(float(x), 4) for x in vals]
    except (TypeError, ValueError):
        return None


def normalize_hotspots(
    raw: Any,
    *,
    context: str,
    max_n: int = MAX_HOTSPOTS,
) -> List[Dict[str, Any]]:
    """``{id, label, body, source, grounded, approved, position, imageIndex}``; deduped, capped.

    ``grounded`` is recomputed from ``source`` against the documents every time, so an
    admin edit cannot silently keep a stale grounding flag. ``approved`` is the admin
    override for text they wrote themselves.
    """
    out: List[Dict[str, Any]] = []
    seen_labels: set[str] = set()
    seen_ids: set[str] = set()
    for item in _as_list(raw):
        h = _as_dict(item)
        label = " ".join(_str(h.get("label") or h.get("title")).split())[:80]
        body = " ".join(_str(h.get("body") or h.get("text")).split())[:600]
        if len(label) < 2 or not body:
            continue
        if label.lower() in seen_labels:
            continue
        seen_labels.add(label.lower())
        source = " ".join(_str(h.get("source") or h.get("source_quote")).split())[:400]
        hid = _str(h.get("id")) or f"hs-{_slug(label)}"
        while hid in seen_ids:
            hid = f"{hid}-{len(out) + 1}"
        seen_ids.add(hid)
        try:
            image_index = int(h["imageIndex"]) if h.get("imageIndex") is not None else None
        except (TypeError, ValueError):
            image_index = None
        out.append(
            {
                "id": hid[:60],
                "label": label,
                "body": body,
                "source": source,
                "grounded": bool(source) and quote_is_grounded(source, context),
                "approved": h.get("approved") is True,
                "position": _position(h.get("position")),
                "imageIndex": image_index,
            }
        )
        if len(out) >= max_n:
            break
    return out


def merge_hotspots(
    existing: Sequence[Dict[str, Any]], suggested: Sequence[Dict[str, Any]]
) -> List[Dict[str, Any]]:
    """Re-analysis keeps admin-edited/placed hotspots and appends new suggestions."""
    kept = [h for h in existing if h.get("approved") or h.get("position")]
    labels = {_str(h.get("label")).lower() for h in kept}
    merged = list(kept)
    for h in suggested:
        if _str(h.get("label")).lower() not in labels:
            merged.append(h)
    return merged[:MAX_HOTSPOTS]


def publishable_hotspots(hotspots: Iterable[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Only document-grounded or admin-approved hotspot text reaches learners."""
    return [h for h in hotspots if h.get("grounded") or h.get("approved")]


# ---------------------------------------------------------------------------
# Lesson attachment
# ---------------------------------------------------------------------------


def asset_terms(title: str, analysis: Optional[Dict[str, Any]]) -> set[str]:
    a = _as_dict(analysis)
    return content_terms(" ".join([title, _str(a.get("subject")), _str(a.get("subject_category"))]))


def lesson_text(content: Dict[str, Any]) -> str:
    c = _as_dict(content)
    parts = [_str(c.get("title"))]
    parts += [_str(_as_dict(kp).get("text")) for kp in _as_list(c.get("keyPoints"))]
    for step in _as_list(c.get("steps")):
        s = _as_dict(step)
        if _str(s.get("type")) != "core_knowledge":
            continue
        parts.append(_str(s.get("summary")))
        for sec in _as_list(s.get("sections")):
            parts += [_str(_as_dict(sec).get("heading")), _str(_as_dict(sec).get("body"))]
        parts += [_str(_as_dict(f).get("fact")) for f in _as_list(s.get("keyFacts"))]
    return " ".join(p for p in parts if p)


def select_hotspots_for_lesson(
    hotspots: Sequence[Dict[str, Any]],
    lesson: str,
    *,
    subject_terms: set[str],
    cap: int = LESSON_HOTSPOT_CAP,
) -> Optional[List[Dict[str, Any]]]:
    """Hotspots for one lesson, or ``None`` when the lesson isn't about this object.

    A lesson qualifies when it names the product (subject terms) or when at least one
    hotspot's text overlaps it. Relevant hotspots come first; if the lesson names the
    product but no hotspot matches, every publishable hotspot is shown.
    """
    terms = content_terms(lesson)
    pub = publishable_hotspots(hotspots)
    scored = [
        (len(content_terms(f"{h.get('label', '')} {h.get('body', '')}") & terms), i, h)
        for i, h in enumerate(pub)
    ]
    relevant = [h for score, _i, h in sorted(scored, key=lambda t: (-t[0], t[1])) if score > 0]
    names_subject = bool(subject_terms & terms)
    if not names_subject and not relevant:
        return None
    return (relevant or pub)[:cap]


def build_visual(
    *,
    asset_id: str,
    title: str,
    model_format: str,
    hotspots: Sequence[Dict[str, Any]],
    image_names: Sequence[str],
    model_name: Optional[str] = None,
) -> Dict[str, Any]:
    """Learner-facing ``core_knowledge.visual``. URLs are derived client-side from ids."""
    return {
        "type": VISUAL_TYPE,
        "assetId": asset_id,
        "title": title,
        "format": model_format,
        "model": model_name if model_format in ("glb", "splat") else None,
        "images": list(image_names)[:24],
        "hotspots": [
            {
                "id": h["id"],
                "label": h["label"],
                "body": h["body"],
                "source": h.get("source") or "",
                "position": h.get("position"),
                "imageIndex": h.get("imageIndex"),
            }
            for h in hotspots
        ],
    }


def with_core_visual(content: Any, visual: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Copy of a lesson_sequence payload with ``core_knowledge.visual`` set or removed."""
    c = dict(_as_dict(content))
    steps = []
    for step in _as_list(c.get("steps")):
        s = dict(_as_dict(step))
        if _str(s.get("type")) == "core_knowledge":
            if visual is None:
                s.pop("visual", None)
            else:
                s["visual"] = visual
        steps.append(s)
    c["steps"] = steps
    return c


def core_visual_asset_id(content: Any) -> str:
    for step in _as_list(_as_dict(content).get("steps")):
        s = _as_dict(step)
        if _str(s.get("type")) == "core_knowledge":
            return _str(_as_dict(s.get("visual")).get("assetId"))
    return ""


def is_lesson_block(block_type: Any) -> bool:
    return _str(block_type) == LESSON_SEQUENCE_BLOCK
