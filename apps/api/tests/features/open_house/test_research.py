"""Desk research stays labeled to the note, the page, or public research."""

import asyncio

from app.features.open_house.research import html_to_text, public_http_url, research_brief


def test_web_search_uses_the_configured_index(monkeypatch):
    from app.features.intelligence.search.providers import SearchResult
    from app.features.open_house import research

    monkeypatch.setattr(research.settings, "PERPLEXITY_API_KEY", "")

    async def fake_search(query, max_results=5):
        assert "zillow.com" in query
        return [
            SearchResult(
                title="Folkestone",
                url="https://www.zillow.com/homedetails/x",
                snippet="Listed at $419,000",
            )
        ]

    monkeypatch.setattr("app.features.intelligence.search.providers.search", fake_search)
    text, cites, detail = asyncio.run(
        research._search_web("Listing URL: https://www.zillow.com/homedetails/x\nRep note: none")
    )
    assert "$419,000" in text
    assert "zillow.com" in cites[0]
    assert "zillow.com" in detail


def test_html_text_skips_scripts():
    text = html_to_text("<html><script>secret 999</script><p>Camry in stock</p></html>")
    assert "Camry" in text
    assert "999" not in text


def test_private_url_is_not_public():
    assert public_http_url("http://127.0.0.1/latest/meta-data") is None
    assert public_http_url("http://169.254.169.254/") is None
    assert public_http_url("file:///etc/passwd") is None


def test_model_cannot_invent_a_price():
    async def fetch_page(_url):
        return "2024 Camry listed at $28,400. Mileage 18000.", "Read dealer.example."

    async def search_web(_query):
        return (
            "A published guide mentions a 5 year warranty.",
            ["https://example.com/guide"],
            "Searched the public web.",
        )

    async def complete(_system, _user):
        return {
            "title": "2024 Camry",
            "overview": "The page lists $28,400.",
            "coaching": "Confirm the $77,777 figure before you say it.",
            "customer_use": "The rep wrote a commute need.",
            "context": "Page and public web.",
            "facts": [
                {
                    "key": "price",
                    "label": "Price",
                    "value": "$28,400",
                    "origin": "page",
                    "detail": "On the page",
                },
                {
                    "key": "price",
                    "label": "Price",
                    "value": "$77,777",
                    "origin": "page",
                    "detail": "Invented",
                },
                {
                    "key": "warranty",
                    "label": "Warranty",
                    "value": "5 year warranty",
                    "origin": "web",
                    "detail": "example.com",
                },
                {
                    "key": "guess",
                    "label": "Guess",
                    "value": "leather seats",
                    "origin": "model",
                    "detail": "Guess",
                },
            ],
            "questions": ["Availability"],
            "practice": [],
        }

    result = asyncio.run(
        research_brief(
            "2024 sedan\nNeed: a reliable commute",
            "https://dealer.example/camry",
            "Automobile",
            fetch_page=fetch_page,
            search_web=search_web,
            search_context=_no_context,
            complete=complete,
        )
    )
    values = [item["value"] for item in result["facts"]]
    assert "$28,400" in values
    assert "$77,777" not in values
    assert "leather seats" not in values
    assert "5 year warranty" in values
    assert "a figure that is not in the sources" in result["coaching"]
    kinds = {item["kind"]: item["status"] for item in result["pulls"]}
    assert kinds["page"] == "ready"
    assert kinds["web"] == "ready"
    assert "model" not in kinds
    assert result["ai_status"] == "ready"


async def _no_context(_subject, _domain, _link):
    return "", [], "Nothing to research beyond the note."


def test_brief_sections_are_grounded_safe_and_cited():
    async def fetch_page(_url):
        return "412 Oak St. 3 bed ranch listed at $489,000.", "Read homes.example."

    async def search_web(_query):
        return (
            "Listing shows a new roof.",
            ["https://homes.example/412-oak"],
            "Searched the public web.",
        )

    async def search_context(subject, _domain, _link):
        assert "412 Oak St" in subject
        return (
            "Maple Ridge Elementary is 0.4 miles away. Riverside Park borders the street.",
            ["https://schools.example/maple", "https://homes.example/412-oak"],
            "Researched the area and market. Sources: schools.example",
        )

    async def complete(_system, user):
        assert "Area and market notes" in user
        return {
            "title": "412 Oak St",
            "domain": "Real estate",
            "overview": "A 3 bed ranch near a park.",
            "facts": [],
            "pros": [
                {"point": "Walk to Riverside Park", "source": "web", "site": "homes.example"},
                {"point": "Great for families with kids", "source": "ai"},
            ],
            "cons": [
                {
                    "point": "Original kitchen",
                    "how_to_handle": "Share the $38,000 quote",
                    "source": "made-up",
                }
            ],
            "insights": [
                {
                    "category": "Schools",
                    "title": "Maple Ridge Elementary",
                    "detail": "0.4 miles away",
                    "source": "web",
                },
                {
                    "category": "Market",
                    "title": "Prices up 12%",
                    "detail": "Year over year",
                    "source": "ai",
                },
            ],
            "audiences": [
                {
                    "segment": "Remote workers",
                    "why": "Spare room for an office",
                    "pitch": "Your office has a park view.",
                },
                {"segment": "Retirees", "why": "Single level", "pitch": "Easy living."},
            ],
            "outreach": {
                "best_channel": "Call, then text",
                "best_time": "Weekdays after 5 pm",
                "opener": "Hi, I am calling about 412 Oak St at $489,000.",
                "discovery_questions": ["What matters most in your next home?", ""],
                "call_flow": ["Introduce yourself", "Ask about timing"],
            },
            "objections": [
                {
                    "question": "Is the price fair?",
                    "why": "Worried about overpaying",
                    "answer": "It is listed at $489,000.",
                    "archetype": "price_vs_size",
                }
            ],
            "practice": [],
        }

    result = asyncio.run(
        research_brief(
            "412 Oak St, 3 bed ranch",
            "https://homes.example/412-oak",
            "Auto",
            fetch_page=fetch_page,
            search_web=search_web,
            search_context=search_context,
            complete=complete,
        )
    )
    assert result["domain"] == "Real estate"
    assert [p["point"] for p in result["pros"]] == ["Walk to Riverside Park"]
    assert result["cons"][0]["source"] == "ai"
    assert "38,000" not in result["cons"][0]["how_to_handle"]
    insights = {i["title"]: i for i in result["insights"]}
    assert insights["Maple Ridge Elementary"]["detail"] == "0.4 miles away"
    assert all("12" not in item["title"] for item in result["insights"])
    assert [a["segment"] for a in result["audiences"]] == ["Remote workers"]
    assert "$489,000" in result["outreach"]["opener"]
    assert result["outreach"]["discovery_questions"] == ["What matters most in your next home?"]
    assert result["objections"][0]["why"] == "Worried about overpaying"
    hosts = [s["host"] for s in result["sources"]]
    assert hosts == ["homes.example", "schools.example"]
    kinds = {item["kind"]: item["status"] for item in result["pulls"]}
    assert kinds["area"] == "ready"


def test_missing_model_still_shows_the_note():
    async def fetch_page(_url):
        return "", "The page did not open."

    async def search_web(_query):
        return "", [], "Public web search is not connected on this server."

    async def complete(_system, _user):
        raise RuntimeError("down")

    result = asyncio.run(
        research_brief(
            "Price: $28,400",
            "",
            "Auto",
            fetch_page=fetch_page,
            search_web=search_web,
            search_context=_no_context,
            complete=complete,
        )
    )
    assert result["facts"][0]["value"] == "$28,400"
    assert result["facts"][0]["origin"] == "you"
    statuses = {item["kind"]: item["status"] for item in result["pulls"]}
    assert statuses["page"] == "skipped"
    assert statuses["web"] == "unavailable"
    assert statuses["area"] == "unavailable"
    assert result["ai_status"] == "unavailable"
    assert result["outreach"]["opener"] == ""
