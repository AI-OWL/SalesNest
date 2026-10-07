"""Pulse rules. Trend numbers are computed here. A model may only rephrase them."""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Optional

_NUMBER = re.compile(r"\d+(?:\.\d+)?%?")
_TAG = re.compile(r"<[^>]+>")

MARKET_MIN_RELEVANCE = 0.4
NUDGE_MIN_RELEVANCE = 0.6
OBJECTION_LIFT = 0.30
WORKING_LIFT = 15
WORKING_SAMPLE = 8
RETENTION_DAYS = 14
NUDGE_MAX_AGE_HOURS = 48


def strip_html(value: str) -> str:
    text = _TAG.sub(" ", value or "")
    return " ".join(text.split())


def clip(value: str, limit: int) -> str:
    text = " ".join((value or "").split())
    if len(text) <= limit:
        return text
    return text[: limit - 1].rstrip() + "…"


def numbers_are_in_source(text: str, source: str) -> bool:
    """Every figure in the card must already be written in the article."""
    hay = source or ""
    for number in _NUMBER.findall(text or ""):
        bare = number[:-1] if number.endswith("%") else number
        if number in hay or bare in hay:
            continue
        return False
    return True


def keyword_relevance(text: str, keywords: list[str]) -> float:
    hay = (text or "").lower()
    if not keywords:
        return 0.0
    hits = sum(1 for keyword in keywords if keyword.lower() in hay)
    if hits == 0:
        return 0.0
    return min(1.0, 0.45 + 0.15 * hits)


def category_from_text(text: str) -> str:
    hay = (text or "").lower()
    if any(word in hay for word in ("rate", "price", "loan", "apr", "cost")):
        return "rate_price"
    if any(word in hay for word in ("competitor", "rival", "market share")):
        return "competitor"
    if any(word in hay for word in ("tax", "regulat", "law", "credit", "ban")):
        return "regulatory"
    if any(word in hay for word in ("season", "holiday", "summer", "winter", "inventory")):
        return "seasonal_demand"
    return "sentiment_news"


def deterministic_card(title: str, excerpt: str, keywords: list[str]) -> Optional[dict]:
    """A card made only from the article text. Irrelevant articles are skipped."""
    source = strip_html(f"{title} {excerpt}")
    if not source:
        return None
    score = keyword_relevance(source, keywords)
    if score < MARKET_MIN_RELEVANCE:
        return None
    headline = clip(strip_html(title) or source, 220)
    body = strip_html(excerpt) or headline
    sentences = re.split(r"(?<=[.!?])\s+", body)
    summary = clip(" ".join(sentences[:2]), 320)
    return {
        "headline": headline,
        "summary": summary,
        "category": category_from_text(source),
        "relevance_score": score,
    }


def accept_model_card(
    payload: dict, title: str, excerpt: str, minimum: float = MARKET_MIN_RELEVANCE
) -> Optional[dict]:
    if not isinstance(payload, dict) or payload.get("skip") is True:
        return None
    headline = str(payload.get("headline") or "").strip()
    summary = str(payload.get("summary") or "").strip()
    category = str(payload.get("category") or "").strip()
    score = payload.get("relevance_score")
    if category not in (
        "rate_price",
        "competitor",
        "regulatory",
        "sentiment_news",
        "seasonal_demand",
    ):
        return None
    if not isinstance(score, (int, float)) or isinstance(score, bool) or float(score) < minimum:
        return None
    if not headline or not summary:
        return None
    source = strip_html(f"{title} {excerpt}")
    card_text = f"{headline} {summary}"
    if not numbers_are_in_source(card_text, source):
        return None
    return {
        "headline": clip(headline, 220),
        "summary": clip(summary, 400),
        "category": category,
        "relevance_score": float(score),
    }


def objection_trends(
    this_week: dict[str, int], last_week: dict[str, int], threshold: float = OBJECTION_LIFT
) -> list[dict]:
    items = []
    for name, count in this_week.items():
        prev = int(last_week.get(name) or 0)
        if prev <= 0 or count <= prev:
            continue
        lift = (count - prev) / prev
        if lift < threshold:
            continue
        pct = int(round(lift * 100))
        label = name.replace("_", " ").strip().title() or "Objection"
        items.append(
            {
                "category": "objection_trend",
                "source_type": "call_capture",
                "source_ref_id": None,
                "figure": pct,
                "headline": f"{label} objections are up {pct}% this week across the store.",
                "summary": f"This week the floor logged {count}. Last week it was {prev}.",
            }
        )
    return items


def handling_lift(
    current: list[float], previous: list[float], min_sample: int = WORKING_SAMPLE
) -> Optional[int]:
    """Percent change in objection handling. None when the sample is too small."""
    if len(current) < min_sample or len(previous) < min_sample:
        return None
    prev = sum(previous) / len(previous)
    cur = sum(current) / len(current)
    if prev <= 0 or cur <= prev:
        return None
    pct = int(round((cur - prev) / prev * 100))
    if pct < WORKING_LIFT:
        return None
    return pct


def whats_working_item(lift: Optional[int]) -> Optional[dict]:
    if lift is None:
        return None
    return {
        "category": "whats_working",
        "source_type": "kpi_rollup",
        "source_ref_id": None,
        "figure": lift,
        "headline": f"Objection handling on this floor is up {lift}% this month.",
        "summary": "The figure is the change in handling across completed conversations, with at least 8 in each month.",
    }


def floor_activity_item(recent: int, prior: int) -> Optional[dict]:
    if recent <= 0:
        return None
    if prior > 0 and recent > prior and (recent - prior) / prior >= OBJECTION_LIFT:
        pct = int(round((recent - prior) / prior * 100))
        return {
            "category": "floor_activity",
            "source_type": "floor_feed",
            "source_ref_id": None,
            "figure": pct,
            "headline": f"Drops on this floor are up {pct}% from last week.",
            "summary": f"{recent} Drops this week. {prior} the week before.",
        }
    if recent >= 3:
        return {
            "category": "floor_activity",
            "source_type": "floor_feed",
            "source_ref_id": None,
            "figure": recent,
            "headline": f"{recent} Drops landed on this floor in the last 7 days.",
            "summary": "That count is published Drops on this dealer only.",
        }
    return None


def momentum_item(this_week: int, last_week: int) -> Optional[dict]:
    if last_week <= 0 or this_week <= last_week:
        return None
    pct = int(round((this_week - last_week) / last_week * 100))
    if pct < 30:
        return None
    return {
        "category": "team_momentum",
        "source_type": "kpi_rollup",
        "source_ref_id": None,
        "figure": pct,
        "headline": f"Cred on this floor is up {pct}% from last week.",
        "summary": f"Cred awarded this week is {this_week}. Last week it was {last_week}.",
    }


def keep_computed_figure(original: str, polished: str, figure: int) -> str:
    """A phrasing pass may not change or drop the number the code already computed."""
    token = str(figure)
    cleaned = " ".join((polished or "").split())
    if token and token in cleaned and token in original:
        return clip(cleaned, 220)
    return original


def retire_before(now: datetime, days: int = RETENTION_DAYS) -> datetime:
    moment = now if now.tzinfo else now.replace(tzinfo=timezone.utc)
    return moment - timedelta(days=days)


def best_pulse_attachment(
    candidates: list[dict],
    *,
    notes: str,
    now: datetime,
    max_age_hours: int = NUDGE_MAX_AGE_HOURS,
    threshold: float = NUDGE_MIN_RELEVANCE,
) -> Optional[dict]:
    """Attach one card only when it is recent and relevant. Otherwise attach nothing."""
    moment = now if now.tzinfo else now.replace(tzinfo=timezone.utc)
    notes_l = (notes or "").lower()
    best: Optional[dict] = None
    best_score = threshold
    for item in candidates:
        published = item.get("at")
        if not isinstance(published, datetime):
            continue
        stamp = published if published.tzinfo else published.replace(tzinfo=timezone.utc)
        age = moment - stamp
        if age < timedelta(0) or age > timedelta(hours=max_age_hours):
            continue
        score = float(item.get("relevance_score") or 0)
        tokens = [str(token).lower() for token in item.get("tokens") or [] if str(token).strip()]
        if notes_l and any(token in notes_l for token in tokens):
            score = max(score, threshold)
        if score < threshold:
            continue
        if best is None or score > best_score:
            best = item
            best_score = score
    return best
