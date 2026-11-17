"""A news item explained in place: grounded in its sources, cited, cached, and safe when the model is down."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from uuid import uuid4

import pytest

from app.features.pulse import news_explain
from app.features.pulse.news_explain import explain_news, ground_text, shape_post
from app.features.pulse.schemas import NewsItemOut


def _item(kind: str = "market") -> NewsItemOut:
    return NewsItemOut(
        id=uuid4(),
        kind=kind,
        lens="industry",
        lens_label="Industry",
        subject="B2B SaaS",
        headline="ServiceNow targets AI workflow bottlenecks",
        summary="ServiceNow launched an AI Workflow Factory for 40 enterprise teams.",
        source_name="CIO",
        source_url="https://www.cio.com/article/1",
        at=datetime(2026, 10, 6, tzinfo=timezone.utc),
    )


@pytest.fixture(autouse=True)
def _fresh_cache():
    news_explain.clear_cache()
    yield
    news_explain.clear_cache()


def test_ground_text_drops_sentences_with_unsourced_numbers():
    corpus = "The launch covers 40 enterprise teams."
    text = "It covers 40 teams. Revenue grew 300% last year. Watch the rollout."
    assert ground_text(text, corpus) == "It covers 40 teams. Watch the rollout."


def test_ground_text_drops_protected_traits():
    assert ground_text("Great for retirees. Fast setup.", "") == "Fast setup."


def test_shape_post_keeps_grounded_parts_and_cites_used_sources():
    item = _item()
    notes = [
        news_explain.item_note(item),
        {"name": "zdnet.com", "url": "https://zdnet.com/a", "text": "Factory ships in 2 phases."},
        {"name": "unused.com", "url": "https://unused.com/b", "text": "Other."},
    ]
    raw = {
        "post": ["ServiceNow launched a factory.", "It ships in 2 phases.", "Sales jumped 900%."],
        "key_points": ["Ships in 2 phases", "Made up 77 numbers"],
        "why_it_matters": "Buyers will ask about AI workflows.",
        "talking_point": "ServiceNow is betting on AI workflows.",
        "used_sources": [2],
    }
    out = shape_post(item, notes, raw)
    assert out is not None and out.generated
    assert out.post == ["ServiceNow launched a factory.", "It ships in 2 phases."]
    assert out.key_points == ["Ships in 2 phases"]
    assert [source.name for source in out.sources] == ["CIO", "zdnet.com"]
    assert out.sources[0].url == "https://www.cio.com/article/1"


def test_explain_uses_search_and_model_then_caches():
    item = _item()
    calls = {"search": 0, "model": 0}

    async def search(_item):
        calls["search"] += 1
        return [{"name": "zdnet.com", "url": "https://zdnet.com/a", "text": "More coverage."}]

    async def complete(system, user):
        calls["model"] += 1
        assert "zdnet.com" in user and "CIO" in user
        assert "B2B SaaS" in system
        assert "market communications editor" in system.lower() or "explainer" in system.lower()
        return {"post": ["ServiceNow launched a factory."], "used_sources": [1, 2]}

    first = asyncio.run(explain_news(item, audience="B2B SaaS", search=search, complete=complete))
    again = asyncio.run(explain_news(item, audience="B2B SaaS", search=search, complete=complete))
    assert first.generated and first.post == ["ServiceNow launched a factory."]
    assert [source.url for source in first.sources] == [
        "https://www.cio.com/article/1",
        "https://zdnet.com/a",
    ]
    assert again == first
    assert calls == {"search": 1, "model": 1}


def test_explain_falls_back_to_the_item_when_the_model_is_down():
    item = _item()

    async def search(_item):
        raise RuntimeError("search down")

    async def complete(system, user):
        raise RuntimeError("model unavailable")

    out = asyncio.run(explain_news(item, search=search, complete=complete))
    assert not out.generated
    assert out.post[0] == item.headline
    assert out.sources[0].name == "CIO"


def test_store_updates_are_never_searched():
    assert asyncio.run(news_explain.search_notes(_item("store"))) == []
