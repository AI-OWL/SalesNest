"""Pluggable adapters for search, LLM, and media during course generation."""

from __future__ import annotations

from typing import Dict, List, Protocol
from urllib.parse import urlparse

from app.features.course_engine.schemas import CourseConfig, GenerationSource, SyllabusModule


class SearchAdapter(Protocol):
    def search(self, query: str, config: CourseConfig) -> List[GenerationSource]: ...


class LlmAdapter(Protocol):
    def complete(self, prompt: str) -> str: ...


class MediaAdapter(Protocol):
    def plan(self, module: SyllabusModule, config: CourseConfig) -> List[str]: ...


def _domain(url: str) -> str:
    try:
        return urlparse(url).hostname.replace("www.", "") if urlparse(url).hostname else ""
    except Exception:
        return ""


def domain_allowed(url: str, config: CourseConfig) -> bool:
    host = _domain(url)
    if not host:
        return False
    blocked = {item.lower().lstrip(".") for item in config.blocked_domains}
    allowed = {item.lower().lstrip(".") for item in config.allowed_domains}
    if any(host == item or host.endswith(f".{item}") for item in blocked):
        return False
    if allowed and not any(host == item or host.endswith(f".{item}") for item in allowed):
        return False
    return True


class MockSearchAdapter:
    def search(self, query: str, config: CourseConfig) -> List[GenerationSource]:
        seeds = list(config.source_urls) or [
            "https://www.honda.com/research",
            "https://automobiles.honda.com/tools",
            "https://hondanews.com/releases",
        ]
        if config.recency == "current_year":
            seeds.append("https://hondanews.com/current-year")
        out: List[GenerationSource] = []
        for url in seeds:
            if not domain_allowed(url, config) and config.allowed_domains:
                continue
            if not domain_allowed(url, config) and config.blocked_domains:
                continue
            host = _domain(url) or "source.local"
            out.append(GenerationSource(url=url, domain=host, title=f"{query} · {host}"))
        return out[:6]


class MockLlmAdapter:
    def complete(self, prompt: str) -> str:
        return prompt[:240]


class MockMediaAdapter:
    def plan(self, module: SyllabusModule, config: CourseConfig) -> List[str]:
        planned: List[str] = []
        if config.media.diagrams:
            planned.append("diagram")
        if config.media.images:
            planned.append("image")
        if config.media.interactive_quizzes and config.assessment != "none":
            planned.append("quiz")
        if config.media.code_blocks:
            planned.append("lab")
        return planned or ["lesson"]


def default_providers() -> Dict[str, object]:
    return {
        "search": MockSearchAdapter(),
        "llm": MockLlmAdapter(),
        "media": MockMediaAdapter(),
    }
