"""Course generation pipeline: tenant context → vehicle grounding → blueprint → persist."""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from uuid import UUID

from app.features.course_engine.grounding import fetch_vehicle_grounding, load_tenant_context
from app.features.course_engine.persist import persist_blueprint
from app.features.course_engine.schemas import CourseBlueprint
from app.features.course_engine.synthesize import repair_blueprint, synthesize_blueprint

logger = logging.getLogger(__name__)


def build_blueprint(
    tenant_id: str,
    vehicle_query: str,
    *,
    extra_docs: str = "",
    blueprint_id: Optional[str] = None,
) -> Dict[str, Any]:
    context = load_tenant_context(tenant_id, extra_docs=extra_docs)
    grounding = fetch_vehicle_grounding(vehicle_query)
    payload = synthesize_blueprint(
        context,
        grounding,
        vehicle_query=vehicle_query,
        blueprint_id=blueprint_id,
    )
    try:
        CourseBlueprint.model_validate(payload)
    except Exception:
        logger.warning("blueprint validation failed; running repair pass")
        payload = repair_blueprint(payload, context)
        CourseBlueprint.model_validate(payload)
    return payload


def generate_and_persist(
    *,
    tenant_id: str,
    user_id: str,
    vehicle_query: str,
    course_id: UUID,
    extra_docs: str = "",
    course_title: Optional[str] = None,
) -> Dict[str, Any]:
    blueprint = build_blueprint(
        tenant_id,
        vehicle_query,
        extra_docs=extra_docs,
        blueprint_id=str(course_id),
    )
    persist_blueprint(
        blueprint,
        course_id=course_id,
        organization_id=UUID(str(tenant_id)),
        user_id=UUID(str(user_id)),
        course_title=course_title,
    )
    return blueprint
