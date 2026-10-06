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
        return "A published guide mentions a 5 year warranty.", ["https://example.com/guide"], "Searched the public web."

    async def complete(_system, _user):
        return {
            "title": "2024 Camry",
            "overview": "The page lists $28,400.",
            "coaching": "Confirm the $77,777 figure before you say it.",
            "customer_use": "The rep wrote a commute need.",
            "context": "Page and public web.",
            "facts": [
                {"key": "price", "label": "Price", "value": "$28,400", "origin": "page", "detail": "On the page"},
                {"key": "price", "label": "Price", "value": "$77,777", "origin": "page", "detail": "Invented"},
                {"key": "warranty", "label": "Warranty", "value": "5 year warranty", "origin": "web", "detail": "example.com"},
                {"key": "guess", "label": "Guess", "value": "leather seats", "origin": "model", "detail": "Guess"},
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
    assert kinds["model"] == "ready"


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
            complete=complete,
        )
    )
    assert result["facts"][0]["value"] == "$28,400"
    assert result["facts"][0]["origin"] == "you"
    statuses = {item["kind"]: item["status"] for item in result["pulls"]}
    assert statuses["page"] == "skipped"
    assert statuses["web"] == "unavailable"
    assert statuses["model"] == "unavailable"
