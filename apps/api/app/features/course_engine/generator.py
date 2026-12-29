"""Syllabus planning and generation events for the admin course wizard."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from typing import Any, AsyncIterator, Dict, List
from uuid import uuid4

from app.features.course_engine.pipeline import build_blueprint
from app.features.course_engine.providers import default_providers
from app.features.course_engine.schemas import (
    CourseConfig,
    GenerationEvent,
    GenerationSource,
    SyllabusModule,
    SyllabusOutline,
)
from app.features.course_engine.synthesize import _flash, _lesson


def _looks_like_vehicle(config: CourseConfig) -> str:
    query = (config.vehicle_query or config.title or "").strip()
    blob = query.lower()
    if any(
        token in blob
        for token in ("honda", "kia", "toyota", "accord", "civic", "ev9", "suv", "sedan")
    ):
        return query.replace(" sales training", "").strip()
    return ""


def build_syllabus(config: CourseConfig) -> SyllabusOutline:
    providers = default_providers()
    media: Any = providers["media"]
    titles = [item.strip() for item in config.must_include if item.strip()]
    while len(titles) < config.module_count:
        titles.append(f"Module {len(titles) + 1}: {config.title}")
    titles = titles[: config.module_count]
    modules: List[SyllabusModule] = []
    for index, title in enumerate(titles, start=1):
        module = SyllabusModule(
            id=f"mod-{index}",
            title=title if not title.startswith("Module ") else title.split(": ", 1)[-1],
            summary=f"{config.goal} Focus: {title}. Audience: {config.audience_custom or config.audience}.",
            learning_objectives=[
                f"Apply {title} on the job",
                config.goal,
            ],
            planned_media=[],
        )
        module.planned_media = media.plan(module, config)
        modules.append(module)
    return SyllabusOutline(title=config.title, goal=config.goal, modules=modules)


def _generic_blueprint(
    config: CourseConfig, syllabus: SyllabusOutline, tenant_id: str
) -> Dict[str, Any]:
    modules = []
    citations = ["policy.vin.sticker"] if config.require_citations else []
    for module in syllabus.modules:
        lessons = []
        for step, suffix in enumerate(("overview", "practice"), start=1):
            lessons.append(
                _lesson(
                    lid=f"{module.id}-l{step}",
                    title=f"{module.title} · {suffix}",
                    minutes=max(6, config.duration_minutes // max(1, len(syllabus.modules) * 2)),
                    headline=module.title,
                    body=module.summary,
                    points=module.learning_objectives,
                    hints=["Confirm claims against the approved source set."],
                    citations=citations,
                    cards=[
                        _flash(
                            f"fc-{module.id}-{step}",
                            f"What is the goal of {module.title}?",
                            module.summary,
                            "spec",
                            citations[0] if citations else None,
                        )
                    ],
                    questions=(
                        [
                            {
                                "id": f"q-{module.id}-{step}",
                                "prompt": f"Which statement matches {module.title}?",
                                "choices": [
                                    module.learning_objectives[0],
                                    "Skip source checks",
                                    "Invent missing specs",
                                ],
                                "correctIndex": 0,
                                "explanation": module.summary,
                            }
                        ]
                        if config.assessment != "none" and config.media.interactive_quizzes
                        else []
                    ),
                    practice={
                        "channel": "walk_in",
                        "persona": "learner",
                        "openingLine": "Walk me through this.",
                        "guardrails": config.out_of_scope,
                        "criticalFailRules": ["Inventing unverified facts"],
                        "rubricWeights": {
                            "factAccuracy": 30,
                            "benefitMapping": 25,
                            "suitability": 20,
                            "clarity": 15,
                            "objectionHandling": 10,
                        },
                        "policyRefs": citations,
                    },
                    visual=None,
                    podcast_lines=[module.summary],
                )
            )
        modules.append(
            {
                "id": module.id,
                "code": f"M{len(modules) + 1}",
                "title": module.title,
                "objective": module.summary,
                "skillTags": ["generated"],
                "lessons": lessons,
            }
        )
    return {
        "id": str(uuid4()),
        "tenantId": tenant_id,
        "vehicleQuery": config.vehicle_query or config.title,
        "modelYear": None,
        "make": None,
        "model": None,
        "status": "draft",
        "policyVaultVersion": "wizard-v1",
        "groundingSources": [],
        "modules": modules,
        "spacedReinforcement": [],
        "disclosure": "Verify source material before publishing.",
        "trims": [],
        "yearCompare": None,
        "watchLinks": [],
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }


def assemble_blueprint(
    config: CourseConfig,
    syllabus: SyllabusOutline,
    *,
    tenant_id: str,
    extra_docs: str = "",
) -> Dict[str, Any]:
    vehicle = _looks_like_vehicle(config)
    if vehicle:
        return build_blueprint(tenant_id, vehicle, extra_docs=extra_docs)
    return _generic_blueprint(config, syllabus, tenant_id)


def _event(**kwargs: Any) -> GenerationEvent:
    return GenerationEvent(**kwargs)


async def iter_generation_events(
    *,
    job_id: str,
    course_id: str,
    config: CourseConfig,
    syllabus: SyllabusOutline,
    tenant_id: str,
) -> AsyncIterator[GenerationEvent]:
    providers = default_providers()
    search: Any = providers["search"]
    sources: List[GenerationSource] = []

    yield _event(
        type="status",
        stage="planning",
        message="Finalizing module graph and prompts",
        job_id=job_id,
        course_id=course_id,
    )
    await asyncio.sleep(0.25)

    if config.source_mode != "closed_book":
        yield _event(
            type="search",
            stage="research",
            message="Searched the web",
            job_id=job_id,
            course_id=course_id,
        )
        await asyncio.sleep(0.2)
        found = search.search(config.vehicle_query or config.title, config)
        sources.extend(found)
        yield _event(
            type="browse",
            stage="research",
            message=f"Browsed {len(found)} pages",
            source_count=len(sources),
            sources=sources,
            job_id=job_id,
            course_id=course_id,
        )
        await asyncio.sleep(0.2)
    else:
        docs = config.source_docs or config.source_urls
        yield _event(
            type="extract",
            stage="research",
            message=f"Parsed {len(docs)} uploaded source{'s' if len(docs) != 1 else ''}",
            source_count=len(docs),
            job_id=job_id,
            course_id=course_id,
        )
        await asyncio.sleep(0.2)

    yield _event(
        type="status",
        stage="media",
        message="Generating diagrams and visual specs",
        source_count=len(sources),
        sources=sources,
        job_id=job_id,
        course_id=course_id,
    )
    await asyncio.sleep(0.2)

    for module in syllabus.modules:
        yield _event(
            type="compile",
            stage="assembly",
            message=f"Compiling {module.title}...",
            module_id=module.id,
            module_title=module.title,
            source_count=len(sources),
            sources=sources,
            job_id=job_id,
            course_id=course_id,
        )
        await asyncio.sleep(0.28)
        yield _event(
            type="compile",
            stage="assembly",
            status="complete",
            message=f"Compiled {module.title}",
            module_id=module.id,
            module_title=module.title,
            source_count=len(sources),
            sources=sources,
            job_id=job_id,
            course_id=course_id,
        )

    yield _event(
        type="course_complete",
        stage="assembly",
        status="complete",
        message="Course ready",
        source_count=len(sources),
        sources=sources,
        job_id=job_id,
        course_id=course_id,
    )
