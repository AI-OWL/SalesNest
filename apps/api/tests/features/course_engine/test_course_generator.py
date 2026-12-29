"""Wizard config, syllabus planning, and domain filters."""

from app.features.course_engine.generator import assemble_blueprint, build_syllabus
from app.features.course_engine.providers import MockSearchAdapter, domain_allowed
from app.features.course_engine.schemas import CourseBlueprint, CourseConfig, GenerationSource


def _config(**overrides) -> CourseConfig:
    payload = {
        "title": "2026 Honda Accord sales training",
        "goal": "By the end, the learner will be able to quote verified Accord facts.",
        "module_count": 4,
        "must_include": ["Walkaround", "Trims"],
        "source_mode": "hybrid",
        "allowed_domains": ["honda.com", "hondanews.com"],
        "blocked_domains": ["example.com"],
    }
    payload.update(overrides)
    return CourseConfig.model_validate(payload)


def test_syllabus_honors_module_count_and_must_include():
    outline = build_syllabus(_config())
    assert len(outline.modules) == 4
    assert outline.modules[0].title == "Walkaround"
    assert outline.modules[1].title == "Trims"
    assert outline.modules[0].planned_media


def test_domain_allow_and_block_lists():
    config = _config()
    assert domain_allowed("https://automobiles.honda.com/accord", config) is True
    assert domain_allowed("https://example.com/page", config) is False
    assert domain_allowed("https://kia.com/ev9", config) is False


def test_closed_book_search_adapter_still_filters_blocked_urls():
    config = _config(
        source_mode="closed_book",
        source_urls=["https://example.com/secret", "https://hondanews.com/ok"],
        allowed_domains=[],
    )
    found = MockSearchAdapter().search("Accord", config)
    urls = {item.url for item in found}
    assert "https://example.com/secret" not in urls
    assert any("hondanews.com" in url for url in urls)


def test_generic_blueprint_validates_when_not_a_vehicle():
    config = _config(
        title="Objection handling foundations", vehicle_query=None, module_count=3, must_include=[]
    )
    outline = build_syllabus(config)
    blueprint = assemble_blueprint(config, outline, tenant_id="tenant-test")
    parsed = CourseBlueprint.model_validate(blueprint)
    assert len(parsed.modules) == 3
    assert all(len(module.lessons) >= 2 for module in parsed.modules)


def test_generation_source_shape():
    source = GenerationSource(url="https://honda.com", domain="honda.com", title="Honda")
    assert source.domain == "honda.com"
