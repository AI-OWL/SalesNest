"""Product-image helpers used when course generation searches for verified photos."""

from app.features.hatch_ai.web_search import citation_urls, parse_json_object
from app.features.hatch_courses.lesson_product_media import (
    extract_page_image_urls,
    fact_supported,
    image_ext,
    lesson_needs_product_visual,
    names_match,
    normalize_search_products,
    page_title,
)


def test_product_lesson_is_detected():
    assert lesson_needs_product_visual(
        module_title="Solutions You Provide",
        lesson_title="Mastering the GMC Sierra Lineup",
        core_text="The 2027 Sierra lineup includes Denali and AT4X.",
        company_context="COMPANY: Lakeside GMC",
    )


def test_skill_lesson_skips_product_search():
    assert not lesson_needs_product_visual(
        module_title="Mindset & Performance",
        lesson_title="Staying steady after a no",
        core_text="Reset after a rejection and prepare the next conversation.",
        company_context="COMPANY: Northwind Freight. We sell quoting software.",
    )


def test_normalize_search_products_requires_https_source():
    cards = normalize_search_products(
        {
            "products": [
                {
                    "name": "2027 GMC Sierra Denali",
                    "trim": "Denali",
                    "facts": ["Denali adds chrome exterior accents"],
                    "source_url": "https://www.gmc.com/trucks/sierra",
                    "image_url": "https://www.gmc.com/sierra-denali.jpg",
                },
                {"name": "Invented", "source_url": "http://example.com"},
            ]
        }
    )
    assert len(cards) == 1
    assert cards[0]["trim"] == "Denali"
    assert cards[0]["sourceUrl"].startswith("https://")


def test_page_image_and_title_extraction():
    html = """
    <html><head>
      <title>2027 GMC Sierra Denali</title>
      <meta property="og:image" content="/photos/denali.jpg" />
    </head></html>
    """
    assert page_title(html) == "2027 GMC Sierra Denali"
    assert extract_page_image_urls(html, "https://www.gmc.com/trucks/sierra")[0] == (
        "https://www.gmc.com/photos/denali.jpg"
    )


def test_names_and_facts_must_match_source_text():
    evidence = "2027 GMC Sierra Denali official photo and chrome exterior accents"
    assert names_match("2027 GMC Sierra Denali", evidence)
    assert not names_match("Kia Sportage", evidence)
    assert fact_supported("Denali adds chrome exterior accents", evidence)
    assert not fact_supported("Towing capacity is 14000 pounds", evidence)


def test_image_ext_rejects_html():
    assert image_ext(b"\xff\xd8\xff" + b"\x00" * 20) == "jpg"
    assert image_ext(b"<html>not an image</html>") is None


def test_web_search_json_and_citations():
    parsed = parse_json_object('Here you go:\n```json\n{"products": []}\n```')
    assert parsed == {"products": []}
    urls = citation_urls(
        {
            "output": [
                {
                    "type": "web_search_call",
                    "action": {"sources": [{"url": "https://www.gmc.com/trucks/sierra"}]},
                },
                {
                    "type": "message",
                    "content": [
                        {
                            "type": "output_text",
                            "text": "{}",
                            "annotations": [{"url": "https://www.gmc.com/trucks/sierra"}],
                        }
                    ],
                },
            ]
        }
    )
    assert urls == ["https://www.gmc.com/trucks/sierra"]
