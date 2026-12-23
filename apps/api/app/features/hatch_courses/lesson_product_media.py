"""Verified product images for lesson_sequence generation.

Product lessons search the public web through OpenAI, keep only https images
whose source page names the same product, store the bytes as a visual asset,
and attach a product-explorer payload. Company documents stay the source of
dealer-specific claims; web facts are labeled with their published source.
"""

from __future__ import annotations

import html
import logging
import re
from typing import Any, Dict, List, Optional, Sequence, Tuple
from urllib.parse import urljoin, urlparse
from uuid import UUID

from starlette.concurrency import run_in_threadpool

from app.core.database import get_db_session
from app.features.hatch_ai.web_search import openai_web_search_json
from app.features.hatch_courses.lesson_sequence import core_knowledge_text
from app.features.visual_assets.analysis import VISUAL_TYPE, with_core_visual
from app.features.visual_assets.media import (
    VisualAssetMedia,
    classify_upload,
    new_name,
    validate_bytes,
)
from app.features.visual_assets.remote import check_public_https_url, fetch_public_file
from app.models.hatch_visual_assets import HatchVisualAsset

logger = logging.getLogger(__name__)

MAX_CARDS = 4
MIN_IMAGE_BYTES = 8_000
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_PAGE_BYTES = 1_500_000

_PRODUCT_HINTS = (
    "product",
    "solution",
    "lineup",
    "trim",
    "model",
    "vehicle",
    "truck",
    "suv",
    "roof",
    "package",
    "equipment",
    "feature",
)
_SKILL_ONLY = (
    "mindset",
    "voicemail",
    "follow-up",
    "follow up",
    "professionalism",
    "discovery",
    "objection",
    "closing",
    "your pitch",
    "your role",
    "prospect",
    "terminology",
)
_OG_IMAGE = re.compile(
    r'<meta[^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\'][^>]+content=["\']([^"\']+)["\']',
    re.I,
)
_OG_IMAGE_REV = re.compile(
    r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\']',
    re.I,
)
_TITLE = re.compile(r"<title[^>]*>(.*?)</title>", re.I | re.S)
_TAG = re.compile(r"<[^>]+>")
_TOKEN = re.compile(r"[a-z0-9]{3,}")
_HTTPS = re.compile(r"https://[^\s\"'<>]+")


def first_https(value: Any) -> str:
    match = _HTTPS.search(_str(value))
    return match.group(0).rstrip(").,]") if match else ""


_SEARCH_INSTRUCTIONS = """You find official public product pages and photos for a sales lesson.
Use web search. Prefer the manufacturer or the company's own site.
Never invent prices, towing ratings, packages, equipment, or image URLs.
If you cannot verify a fact or photo from a page you opened, omit it.

Return JSON only:
{"products":[{
  "name": "full product name including model year when published",
  "trim": "trim or variant, or empty",
  "caption": "one sentence describing what the photo shows",
  "facts": ["short verified fact from the source page"],
  "source_url": "https:// exact page URL you opened",
  "source_name": "publisher name",
  "image_url": "https:// direct image file URL, or empty"
}]}
source_url and image_url must be real https URLs copied from the search results.
Never put a description, citation label, or placeholder in those fields.
Return 1 to 4 products that match the lesson. Each image must show that exact product or trim."""


def _str(value: Any) -> str:
    return str(value or "").strip()


def _tokens(text: str) -> set[str]:
    return set(_TOKEN.findall((text or "").lower()))


def lesson_needs_product_visual(
    *,
    module_title: str,
    lesson_title: str,
    core_text: str,
    company_context: str,
) -> bool:
    lesson_blob = " ".join([module_title, lesson_title, core_text]).lower()
    skill_only = any(hint in (module_title or "").lower() for hint in _SKILL_ONLY)
    productish = any(hint in lesson_blob for hint in _PRODUCT_HINTS)
    named = bool(re.search(r"\b(19|20)\d{2}\b", lesson_blob)) or bool(
        re.search(
            r"\b[A-Z][A-Za-z0-9-]{2,}(?:\s+[A-Z0-9][A-Za-z0-9-]{1,}){1,4}\b",
            lesson_title or "",
        )
    )
    if skill_only and not productish:
        return False
    company_product = any(hint in (company_context or "")[:1500].lower() for hint in _PRODUCT_HINTS)
    return productish or named or company_product


def product_search_query(
    *,
    module_title: str,
    lesson_title: str,
    core_text: str,
    company_context: str,
) -> str:
    company_line = ""
    for line in (company_context or "").splitlines():
        if line.strip():
            company_line = line.strip()[:180]
            break
    return (
        f"Company context: {company_line or 'unknown company'}\n"
        f"Module: {module_title}\n"
        f"Lesson: {lesson_title}\n"
        f"What the lesson teaches:\n{(core_text or '')[:1200]}\n\n"
        "Find the official product or trim photos and the published facts a salesperson "
        "must not get wrong. Include the source page for every product."
    )


_IMAGE_ATTR = re.compile(
    r"""(?:src|data-src|content|href)=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']""",
    re.I,
)
_IMAGE_ABS = re.compile(r"https://[^\s\"'<>]+\.(?:jpg|jpeg|png|webp)(?:\?[^\s\"'<>]*)?", re.I)
_SKIP_IMAGE = ("logo", "icon", "sprite", "placeholder", "pixel", "avatar", "favicon")


def extract_page_image_urls(page_html: str, page_url: str, *, prefer: str = "") -> List[str]:
    found: List[str] = []

    def add(raw: str) -> None:
        cleaned = html.unescape(raw.strip()).split("]")[0].split(")")[0]
        url = urljoin(page_url, cleaned)
        low = url.lower()
        if not url.startswith("https://") or url in found:
            return
        if any(skip in low for skip in _SKIP_IMAGE):
            return
        found.append(url)

    for pattern in (_OG_IMAGE, _OG_IMAGE_REV):
        for match in pattern.findall(page_html or ""):
            add(match)
    for match in _IMAGE_ABS.findall(page_html or ""):
        add(match)
    for match in _IMAGE_ATTR.findall(page_html or ""):
        add(match)

    prefer_tokens = _tokens(prefer)
    if prefer_tokens:
        found.sort(
            key=lambda url: -len(prefer_tokens & _tokens(url.replace("-", " ").replace("_", " ")))
        )
    return found[:12]


def page_title(page_html: str) -> str:
    match = _TITLE.search(page_html or "")
    if not match:
        return ""
    return _TAG.sub("", html.unescape(match.group(1))).strip()


def page_text(page_html: str) -> str:
    text = _TAG.sub(" ", page_html or "")
    return html.unescape(re.sub(r"\s+", " ", text)).strip()


def image_ext(data: bytes) -> Optional[str]:
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if len(data) >= 12 and data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "webp"
    return None


def names_match(product: str, evidence: str) -> bool:
    want = _tokens(product)
    have = _tokens(evidence)
    if not want:
        return False
    distinctive = {t for t in want if t not in {"the", "and", "with", "for", "new"}}
    if not distinctive:
        return False
    return len(distinctive & have) >= max(1, min(2, len(distinctive)))


def fact_supported(fact: str, evidence: str) -> bool:
    terms = [t for t in _tokens(fact) if t not in {"the", "and", "with", "for", "from"}]
    if len(terms) < 2:
        return False
    have = _tokens(evidence)
    return len(set(terms) & have) >= max(2, len(terms) // 2)


def normalize_search_products(raw: Any) -> List[Dict[str, Any]]:
    products = raw.get("products") if isinstance(raw, dict) else raw
    out: List[Dict[str, Any]] = []
    if not isinstance(products, list):
        return out
    for item in products[:MAX_CARDS]:
        if not isinstance(item, dict):
            continue
        name = _str(item.get("name"))
        source = first_https(
            item.get("source_url")
            or item.get("sourceUrl")
            or item.get("official_page_url")
            or item.get("page_url")
        )
        if not name or not source:
            continue
        facts = [_str(f) for f in (item.get("facts") or []) if _str(f)][:4]
        out.append(
            {
                "name": name[:120],
                "trim": _str(item.get("trim"))[:80],
                "caption": _str(item.get("caption"))[:220],
                "facts": facts,
                "sourceUrl": source,
                "sourceName": _str(item.get("source_name") or item.get("sourceName"))[:80],
                "imageUrl": first_https(item.get("image_url") or item.get("imageUrl")),
            }
        )
    return out


def _fetch_page(url: str) -> Tuple[str, str]:
    safe = check_public_https_url(url, what="product page")
    data = fetch_public_file(
        safe, max_bytes=MAX_PAGE_BYTES, accept="text/html,application/xhtml+xml"
    )
    text = data.decode("utf-8", errors="replace")
    return safe, text


def _fetch_image(url: str) -> Tuple[bytes, str]:
    safe = check_public_https_url(url, what="product photo")
    data = fetch_public_file(
        safe, max_bytes=MAX_IMAGE_BYTES, accept="image/jpeg,image/png,image/webp"
    )
    ext = image_ext(data)
    if not ext or len(data) < MIN_IMAGE_BYTES:
        raise ValueError("Not a usable product photo")
    validate_bytes("image", ext, data, f"product.{ext}")
    return data, ext


def resolve_product_card(card: Dict[str, Any], company_context: str) -> Optional[Dict[str, Any]]:
    """Keep a card only when the source page names the product and a photo downloads."""
    try:
        source_url, html_text = _fetch_page(card["sourceUrl"])
    except Exception as exc:
        logger.info("[lesson-media] source page failed %s: %s", card.get("sourceUrl"), exc)
        return None
    evidence = " ".join([page_title(html_text), page_text(html_text)[:8000], source_url])
    label = " ".join(p for p in (card.get("name"), card.get("trim")) if p)
    if not names_match(label, evidence):
        logger.info("[lesson-media] source page does not name %r", label)
        return None
    candidates = []
    if card.get("imageUrl"):
        candidates.append(card["imageUrl"])
    page_images = extract_page_image_urls(html_text, source_url, prefer=label)
    trim = (card.get("trim") or "").lower()
    trim_tokens = _tokens(trim)

    def image_score(url: str) -> int:
        low = url.lower()
        score = 0
        if "exterior" in low or "-ext" in low or ".ext" in low:
            score += 4
        if "interior" in low or "-int" in low:
            score -= 3
        if trim_tokens and trim_tokens <= _tokens(low.replace("-", " ").replace("_", " ")):
            score += 5
        if "ultimate" not in trim and (
            "ultimate" in low or "denali-ult" in low or "denali_ult" in low
        ):
            score -= 8
        if trim and "denali" in trim and "denali" not in low:
            score -= 2
        return score

    page_images.sort(key=image_score, reverse=True)
    candidates.extend(page_images)
    image_bytes = b""
    ext = ""
    image_url = ""
    for candidate in candidates:
        try:
            image_bytes, ext = _fetch_image(candidate)
            image_url = candidate
            break
        except Exception:
            continue
    if not image_bytes:
        return None
    kept_facts = []
    ground = f"{evidence}\n{company_context or ''}"
    for fact in card.get("facts") or []:
        if fact_supported(fact, ground):
            kept_facts.append(fact)
    return {
        **card,
        "sourceUrl": source_url,
        "imageUrl": image_url,
        "facts": kept_facts[:4],
        "caption": card.get("caption")
        or f"{label} from {card.get('sourceName') or urlparse(source_url).hostname}",
        "_bytes": image_bytes,
        "_ext": ext,
    }


def persist_product_visual(
    *,
    organization_id: UUID,
    course_id: Optional[UUID],
    title: str,
    cards: Sequence[Dict[str, Any]],
) -> Dict[str, Any]:
    store = VisualAssetMedia()
    media_rows: List[Dict[str, Any]] = []
    stored_cards: List[Dict[str, Any]] = []
    with get_db_session() as db:
        asset = HatchVisualAsset(
            organization_id=organization_id,
            course_id=course_id,
            kind="product",
            title=(title or "Product photos")[:200],
            status="ready",
            media=[],
            hotspots=[],
            generation={"provider": "openai_web_search", "pipeline": "lesson_product_media"},
            model_format="images",
            attach_state="done",
        )
        db.add(asset)
        db.flush()
        asset_id = asset.id
        for index, card in enumerate(cards):
            data = card["_bytes"]
            ext = card["_ext"]
            filename = f"product.{ext}"
            kind, out_ext, content_type = classify_upload(filename, None)
            validate_bytes(kind, out_ext, data, filename)
            name = new_name(out_ext)
            store.save(organization_id, asset_id, name, data)
            label = " ".join(p for p in (card.get("name"), card.get("trim")) if p)[:120]
            media_rows.append(
                {
                    "name": name,
                    "kind": "image",
                    "content_type": content_type,
                    "bytes": len(data),
                    "label": label,
                }
            )
            stored_cards.append(
                {
                    "id": f"card-{index + 1}",
                    "name": card["name"],
                    "trim": card.get("trim") or "",
                    "caption": card.get("caption") or "",
                    "facts": list(card.get("facts") or []),
                    "sourceUrl": card.get("sourceUrl") or "",
                    "sourceName": card.get("sourceName") or "",
                    "image": name,
                    "imageIndex": index,
                }
            )
        asset.media = media_rows
        db.flush()
    return {
        "type": VISUAL_TYPE,
        "assetId": str(asset_id),
        "title": title,
        "format": "images",
        "model": None,
        "images": [row["name"] for row in media_rows],
        "hotspots": [
            {
                "id": card["id"],
                "label": " ".join(p for p in (card["name"], card["trim"]) if p),
                "body": card["caption"] or (card["facts"][0] if card["facts"] else card["name"]),
                "source": card["sourceUrl"],
                "position": None,
                "imageIndex": card["imageIndex"],
            }
            for card in stored_cards
        ],
        "cards": stored_cards,
    }


async def enrich_lesson_with_product_media(
    payload: Dict[str, Any],
    *,
    api_key: str,
    module_title: str,
    company_context: str,
    organization_id: Optional[UUID],
    course_id: Optional[UUID] = None,
) -> Dict[str, Any]:
    """Attach verified product photos when the lesson is about a product. Never raises."""
    if not organization_id or not isinstance(payload, dict):
        return payload
    steps = payload.get("steps") if isinstance(payload.get("steps"), list) else []
    core = next(
        (s for s in steps if isinstance(s, dict) and s.get("type") == "core_knowledge"), None
    )
    if not core or core.get("visual"):
        return payload
    core_text = core_knowledge_text(core)
    lesson_title = _str(payload.get("title"))
    if not lesson_needs_product_visual(
        module_title=module_title,
        lesson_title=lesson_title,
        core_text=core_text,
        company_context=company_context,
    ):
        return payload
    try:
        raw, citations = await openai_web_search_json(
            api_key=api_key,
            instructions=_SEARCH_INSTRUCTIONS,
            query=product_search_query(
                module_title=module_title,
                lesson_title=lesson_title,
                core_text=core_text,
                company_context=company_context,
            ),
        )
    except Exception as exc:
        logger.warning("[lesson-media] web search failed for %r: %s", lesson_title, exc)
        return payload
    cards = normalize_search_products(raw)
    if not cards:
        recovered = []
        products = raw.get("products") if isinstance(raw, dict) else []
        for index, item in enumerate(products if isinstance(products, list) else []):
            if not isinstance(item, dict):
                continue
            source = (
                citations[index] if index < len(citations) else (citations[0] if citations else "")
            )
            if not source:
                continue
            recovered.append({**item, "source_url": source})
        cards = normalize_search_products({"products": recovered})
    if not cards and citations:
        cards = normalize_search_products(
            {
                "products": [
                    {
                        "name": lesson_title,
                        "source_url": citations[0],
                        "source_name": urlparse(citations[0]).hostname or "",
                        "facts": [],
                    }
                ]
            }
        )
    resolved: List[Dict[str, Any]] = []
    for card in cards:
        kept = await run_in_threadpool(resolve_product_card, card, company_context)
        if kept:
            resolved.append(kept)
        if len(resolved) >= MAX_CARDS:
            break
    if not resolved:
        logger.info("[lesson-media] no verified photos for %r", lesson_title)
        return payload
    try:
        visual = await run_in_threadpool(
            persist_product_visual,
            organization_id=organization_id,
            course_id=course_id,
            title=lesson_title or module_title,
            cards=resolved,
        )
    except Exception as exc:
        logger.warning("[lesson-media] could not store photos for %r: %s", lesson_title, exc)
        return payload
    quality = dict(payload.get("quality") or {})
    quality["productMedia"] = {
        "cards": len(visual.get("cards") or []),
        "source": "openai_web_search",
    }
    updated = with_core_visual(payload, visual)
    updated["quality"] = quality
    return updated
