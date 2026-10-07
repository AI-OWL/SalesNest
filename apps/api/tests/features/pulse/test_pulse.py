"""Pulse stays scoped, sourced, and unwilling to invent a number."""

import inspect
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from app.features.pulse.algorithms import (
    accept_model_card,
    best_pulse_attachment,
    deterministic_card,
    floor_activity_item,
    handling_lift,
    keep_computed_figure,
    momentum_item,
    numbers_are_in_source,
    objection_trends,
    retire_before,
)
from app.features.pulse.catalog import industry_config_key
from app.features.pulse.fetch import parse_rss
from app.models.pulse import MarketPulseItem


def test_market_cards_require_a_source_and_an_exact_industry():
    assert MarketPulseItem.__table__.c.source_url.nullable is False
    assert industry_config_key("") is None
    assert industry_config_key("Automotive retail") == "automotive"
    assert industry_config_key("Real estate") == "real_estate"
    assert industry_config_key("Plumbing") is None


def test_summarizer_skips_irrelevant_copy_and_rejects_invented_figures():
    assert (
        deterministic_card("Stadium opens downtown", "A ribbon cutting.", ["auto loan rates"])
        is None
    )
    card = deterministic_card(
        "Used car prices ease this week",
        "Dealers saw used car prices slip.",
        ["used car prices"],
    )
    assert card is not None
    assert card["headline"].startswith("Used car prices")
    assert accept_model_card({"skip": True}, "Used car prices", "prices") is None
    invented = accept_model_card(
        {
            "headline": "Rates jumped to 9%",
            "summary": "The article says so.",
            "category": "rate_price",
            "relevance_score": 0.8,
        },
        "Auto loan rates",
        "Rates moved this week.",
    )
    assert invented is None
    assert numbers_are_in_source("Rates are 9%", "now at 6.8%") is False
    assert numbers_are_in_source("Rates are 6.8%", "now at 6.8%") is True


def test_store_numbers_come_from_the_counts():
    assert objection_trends({"price": 11}, {"price": 10}) == []
    jumped = objection_trends({"price_objection": 20}, {"price_objection": 10})
    assert jumped[0]["headline"].count("100%") == 1
    assert handling_lift([1, 2], [1]) is None
    assert handling_lift([80] * 8, [50] * 8) == 60
    assert floor_activity_item(0, 4) is None
    assert "12" in floor_activity_item(12, 12)["headline"]
    assert "50%" in floor_activity_item(12, 8)["headline"]
    assert momentum_item(10, 9) is None
    assert "50%" in momentum_item(15, 10)["headline"]
    assert keep_computed_figure(
        "Cred is up 50% from last week.", "Cred climbed by 80%.", 50
    ).startswith("Cred is up 50%")
    assert "50%" in keep_computed_figure(
        "Cred is up 50% from last week.", "Cred is up 50% on the floor.", 50
    )


def test_routes_do_not_accept_a_client_industry_or_dealer():
    from app.features.pulse import routes

    for fn in (
        routes.industry_pulse,
        routes.store_pulse,
        routes.expand_industry,
        routes.expand_store,
    ):
        names = set(inspect.signature(fn).parameters)
        assert "industry" not in names
        assert "dealership_id" not in names


def test_old_cards_are_retired_and_nudges_stay_gated():
    now = datetime(2026, 10, 5, tzinfo=timezone.utc)
    assert retire_before(now, 14) == now - timedelta(days=14)
    fresh = {
        "headline": "Rates moved",
        "relevance_score": 0.7,
        "at": now - timedelta(hours=2),
        "tokens": ["rates"],
    }
    weak = {**fresh, "relevance_score": 0.5}
    old = {**fresh, "at": now - timedelta(hours=49)}
    assert best_pulse_attachment([weak], notes="", now=now) is None
    assert best_pulse_attachment([old], notes="", now=now) is None
    assert best_pulse_attachment([fresh], notes="", now=now)["headline"] == "Rates moved"
    assert best_pulse_attachment([], notes="rates", now=now) is None


def test_rss_items_keep_their_link():
    xml = """<?xml version="1.0"?><rss><channel><item>
      <title>Used car prices slip</title>
      <link>https://example.com/prices</link>
      <description>Dealers reported used car prices lower.</description>
      </item><item><title>No link</title></item></channel></rss>"""
    rows = parse_rss(xml, "Google News")
    assert len(rows) == 1
    assert rows[0]["url"] == "https://example.com/prices"
    assert rows[0]["title"] == "Used car prices slip"


def test_migration_keeps_source_url_required():
    from pathlib import Path

    sql = Path(__file__).resolve().parents[3].joinpath("migrations/pulse.sql").read_text()
    assert "source_url TEXT NOT NULL" in sql
    assert "removed_at" in sql
    assert uuid4()
