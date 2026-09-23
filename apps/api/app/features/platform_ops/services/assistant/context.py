from __future__ import annotations

import asyncio
import time
from collections.abc import Awaitable, Callable
from datetime import datetime, timezone
from typing import Any, TypeVar

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import AsyncSessionLocal
from app.features.platform_ops.services.assistant.intent import classify_intent
from app.features.platform_ops.services.clients import list_clients
from app.features.platform_ops.services.engagement import get_overview as get_engagement_overview
from app.features.platform_ops.services.engagement import list_org_engagement
from app.features.platform_ops.services.generation import get_overview as get_generation_overview
from app.features.platform_ops.services.generation import list_jobs
from app.features.platform_ops.services.metering import get_anomalies
from app.features.platform_ops.services.metering import get_overview as get_metering_overview
from app.features.platform_ops.services.metering import list_org_metering
from app.features.platform_ops.services.reliability import get_overview as get_reliability_overview
from app.features.platform_ops.services.support import get_overview as get_support_overview
from app.features.platform_ops.services.support import list_tickets

T = TypeVar("T")
CACHE_TTL_SECONDS = 45
_context_cache: dict[str, tuple[float, dict[str, Any]]] = {}


def _dump(value: Any) -> Any:
    if value is None:
        return None
    if hasattr(value, "model_dump"):
        return value.model_dump(mode="json")
    if isinstance(value, list):
        return [_dump(item) for item in value]
    if isinstance(value, dict):
        return {key: _dump(item) for key, item in value.items()}
    return value


async def _with_session(task: Callable[[AsyncSession], Awaitable[T]]) -> T | dict[str, str]:
    try:
        async with AsyncSessionLocal() as db:
            return await task(db)
    except Exception as exc:  # noqa: BLE001
        return {"error": str(exc)}


def _cache_key(domains: frozenset[str]) -> str:
    return "|".join(sorted(domains))


def _get_cached(domains: frozenset[str]) -> dict[str, Any] | None:
    key = _cache_key(domains)
    entry = _context_cache.get(key)
    if not entry:
        return None
    cached_at, payload = entry
    if time.monotonic() - cached_at > CACHE_TTL_SECONDS:
        _context_cache.pop(key, None)
        return None
    return payload


def _set_cached(domains: frozenset[str], payload: dict[str, Any]) -> None:
    _context_cache[_cache_key(domains)] = (time.monotonic(), payload)


async def build_platform_context(_db: AsyncSession, *, message: str) -> dict[str, Any]:
    domains = classify_intent(message)
    cached = _get_cached(domains)
    if cached:
        return {**cached, "generated_at": datetime.now(timezone.utc).isoformat(), "cached": True}

    tasks: dict[str, asyncio.Task] = {}

    if "metering" in domains:
        tasks["metering_overview"] = asyncio.create_task(_with_session(get_metering_overview))
        if any(
            word in message.lower() for word in ("anomal", "budget", "overage", "quota", "over")
        ):
            tasks["metering_anomalies"] = asyncio.create_task(
                _with_session(lambda db: get_anomalies(db, limit=5))
            )
            tasks["metering_overage"] = asyncio.create_task(
                _with_session(
                    lambda db: list_org_metering(db, page=1, limit=5, quota_status="overage")
                )
            )

    if "generation" in domains:
        tasks["generation_overview"] = asyncio.create_task(_with_session(get_generation_overview))
        if any(word in message.lower() for word in ("fail", "error", "stall", "job")):
            tasks["failed_jobs"] = asyncio.create_task(
                _with_session(lambda db: list_jobs(db, page=1, limit=5, status="failed"))
            )

    if "engagement" in domains:
        tasks["engagement_overview"] = asyncio.create_task(_with_session(get_engagement_overview))
        if any(word in message.lower() for word in ("risk", "at risk", "at-risk", "who")):
            tasks["at_risk_engagement"] = asyncio.create_task(
                _with_session(
                    lambda db: list_org_engagement(db, page=1, limit=5, at_risk_only=True)
                )
            )

    if "reliability" in domains:
        tasks["reliability_overview"] = asyncio.create_task(_with_session(get_reliability_overview))

    if "support" in domains:
        tasks["support_overview"] = asyncio.create_task(_with_session(get_support_overview))
        if any(word in message.lower() for word in ("ticket", "open", "sla", "support")):
            tasks["open_tickets"] = asyncio.create_task(
                _with_session(lambda db: list_tickets(db, page=1, limit=5, status="open"))
            )

    if "clients" in domains:
        tasks["clients"] = asyncio.create_task(
            _with_session(lambda db: list_clients(db, page=1, limit=8))
        )

    results = {name: await task for name, task in tasks.items()}

    clients_result = results.get("clients")
    clients_items, clients_total = clients_result if isinstance(clients_result, tuple) else ([], 0)

    onboarding_clients = [
        client
        for client in clients_items
        if client.lifecycle in ("prospect", "onboarding") or client.onboarding_progress_pct < 100
    ][:5]

    payload: dict[str, Any] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "focus_areas": sorted(domains),
        "cached": False,
    }

    if "clients" in domains:
        payload["clients"] = {
            "total": clients_total,
            "organizations": [
                {
                    "name": client.name,
                    "plan": client.plan_type,
                    "lifecycle": client.lifecycle,
                    "health": client.health,
                    "active_team_members": client.usage.active_team_members,
                    "onboarding_stage": client.onboarding_stage,
                    "onboarding_progress_pct": client.onboarding_progress_pct,
                    "dna_completeness_score": client.dna_completeness_score,
                }
                for client in clients_items
            ],
            "onboarding_in_progress": [
                {
                    "name": client.name,
                    "onboarding_stage": client.onboarding_stage,
                    "onboarding_progress_pct": client.onboarding_progress_pct,
                    "dna_completeness_score": client.dna_completeness_score,
                }
                for client in onboarding_clients
            ],
        }

    if "metering" in domains:
        metering_anomalies = results.get("metering_anomalies")
        metering_overage = results.get("metering_overage")
        payload["metering"] = {
            "overview": _dump(results.get("metering_overview")),
            "anomalies": _dump(getattr(metering_anomalies, "items", metering_anomalies)),
            "overage_orgs": _dump(getattr(metering_overage, "items", metering_overage)),
        }

    if "generation" in domains:
        failed_jobs = results.get("failed_jobs")
        payload["generation"] = {
            "overview": _dump(results.get("generation_overview")),
            "recent_failed_jobs": _dump(getattr(failed_jobs, "items", failed_jobs)),
        }

    if "engagement" in domains:
        at_risk = results.get("at_risk_engagement")
        payload["engagement"] = {
            "overview": _dump(results.get("engagement_overview")),
            "at_risk_orgs": _dump(getattr(at_risk, "items", at_risk)),
        }

    if "reliability" in domains:
        payload["reliability"] = {
            "overview": _dump(results.get("reliability_overview")),
        }

    if "support" in domains:
        open_tickets = results.get("open_tickets")
        payload["support"] = {
            "overview": _dump(results.get("support_overview")),
            "open_tickets": _dump(getattr(open_tickets, "items", open_tickets)),
        }

    _set_cached(domains, payload)
    return payload
