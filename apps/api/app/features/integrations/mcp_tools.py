"""MCP tools backed by real SalesNest tables."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import or_

from app.core.config import settings
from app.core.database import get_db_session
from app.models.call_capture import CapturedCall
from app.models.hatch_config import HatchConfig
from app.models.leads import Lead
from app.models.personas import Persona
from app.models.playground_scenario_assignments import PlaygroundScenarioAssignment
from app.models.playground_scenarios import PlaygroundScenario
from app.models.profiles import Profile
from app.models.teams import Team, TeamAssignment
from app.models.training_sessions import TrainingSession

from .service import IntegrationsService

logger = logging.getLogger(__name__)

READ_TOOLS = {
    "list_integrations_status",
    "query_salesnest_data",
    "ask_kota",
    "search_calls",
    "get_upcoming_meetings_and_briefs",
}
WRITE_TOOLS = {
    "trigger_integration_sync",
    "create_roleplay_bot",
    "update_roleplay_bot",
    "create_or_update_scorecard",
    "assign_drill",
    "send_slack_digest",
}

TOOL_SCHEMAS: list[dict[str, Any]] = [
    {
        "name": "list_integrations_status",
        "description": "Return live connection and sync status for this organization's integrations.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "status": {"type": "string", "description": "Optional status filter"},
            },
        },
    },
    {
        "name": "query_salesnest_data",
        "description": "Query calls, reps, deals, teams, or assignments from Postgres.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "entity": {
                    "type": "string",
                    "enum": ["calls", "reps", "deals", "teams", "assignments"],
                },
                "limit": {"type": "integer", "minimum": 1, "maximum": 50},
            },
            "required": ["entity"],
        },
    },
    {
        "name": "ask_kota",
        "description": "Answer a deal-risk or coaching question using real org rows.",
        "inputSchema": {
            "type": "object",
            "properties": {"question": {"type": "string"}},
            "required": ["question"],
        },
    },
    {
        "name": "search_calls",
        "description": "Search captured and training calls by title or status.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 50},
            },
        },
    },
    {
        "name": "get_upcoming_meetings_and_briefs",
        "description": "List upcoming captured meetings for this organization.",
        "inputSchema": {
            "type": "object",
            "properties": {"limit": {"type": "integer", "minimum": 1, "maximum": 50}},
        },
    },
    {
        "name": "trigger_integration_sync",
        "description": "Start an incremental sync for a connected provider.",
        "inputSchema": {
            "type": "object",
            "properties": {"provider": {"type": "string"}},
            "required": ["provider"],
        },
    },
    {
        "name": "create_roleplay_bot",
        "description": "Create a persona and playground scenario for roleplay.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "name": {"type": "string"},
                "industry": {"type": "string"},
                "system_prompt": {"type": "string"},
                "title": {"type": "string"},
            },
            "required": ["name", "system_prompt"],
        },
    },
    {
        "name": "update_roleplay_bot",
        "description": "Update an existing playground scenario.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "scenario_id": {"type": "string"},
                "title": {"type": "string"},
                "description": {"type": "string"},
            },
            "required": ["scenario_id"],
        },
    },
    {
        "name": "create_or_update_scorecard",
        "description": "Store scorecard criteria on the org Hatch config.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "name": {"type": "string"},
                "criteria": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["name", "criteria"],
        },
    },
    {
        "name": "assign_drill",
        "description": "Assign a playground scenario to a rep.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "scenario_id": {"type": "string"},
                "user_id": {"type": "string"},
            },
            "required": ["scenario_id", "user_id"],
        },
    },
    {
        "name": "send_slack_digest",
        "description": "Record a Slack digest request when Slack is connected.",
        "inputSchema": {
            "type": "object",
            "properties": {"channel": {"type": "string"}, "message": {"type": "string"}},
        },
    },
]


class McpToolError(Exception):
    def __init__(self, message: str, status: str = "error"):
        super().__init__(message)
        self.status = status


async def invoke_tool(
    *,
    name: str,
    arguments: dict[str, Any],
    org_id: UUID,
    user_id: UUID,
    role: str,
    scopes: str,
) -> Any:
    if name in WRITE_TOOLS and scopes != "read_write":
        raise McpToolError("This API key is read_only", status="forbidden")
    if name not in READ_TOOLS and name not in WRITE_TOOLS:
        raise McpToolError(f"Unknown tool: {name}")

    service = IntegrationsService()
    if name == "list_integrations_status":
        listed = service.list_integrations(org_id, user_id, role, status=arguments.get("status"))
        live = [
            i.model_dump(mode="json")
            for i in listed.items
            if i.status in {"connected", "syncing", "disconnected", "error"}
        ]
        return {"kpis": listed.kpis.model_dump(), "integrations": live}

    if name == "query_salesnest_data":
        return _query_entity(
            org_id, str(arguments.get("entity")), int(arguments.get("limit") or 20)
        )

    if name == "search_calls":
        return _search_calls(
            org_id, str(arguments.get("query") or ""), int(arguments.get("limit") or 20)
        )

    if name == "get_upcoming_meetings_and_briefs":
        return _upcoming_meetings(org_id, int(arguments.get("limit") or 20))

    if name == "ask_kota":
        return await _ask_kota(org_id, str(arguments.get("question") or ""))

    if name == "trigger_integration_sync":
        item = await service.sync(org_id, user_id, str(arguments["provider"]), actor_label="mcp")
        return item.model_dump(mode="json")

    if name == "create_roleplay_bot":
        return _create_roleplay_bot(org_id, arguments)

    if name == "update_roleplay_bot":
        return _update_roleplay_bot(org_id, arguments)

    if name == "create_or_update_scorecard":
        return _upsert_scorecard(org_id, arguments)

    if name == "assign_drill":
        return _assign_drill(org_id, user_id, arguments)

    if name == "send_slack_digest":
        listed = service.list_integrations(org_id, user_id, role)
        slack = next((i for i in listed.items if i.provider == "slack"), None)
        if not slack or slack.status != "connected":
            raise McpToolError("Slack is not connected")
        return {
            "queued": True,
            "channel": arguments.get("channel") or slack.config_json.get("slack_channel"),
            "message": arguments.get("message") or "SalesNest digest",
        }

    raise McpToolError(f"Unhandled tool: {name}")


def _query_entity(org_id: UUID, entity: str, limit: int) -> dict[str, Any]:
    limit = max(1, min(limit, 50))
    with get_db_session() as db:
        if entity == "reps":
            rows = db.query(Profile).filter(Profile.organization_id == org_id).limit(limit).all()
            return {
                "entity": entity,
                "rows": [
                    {"id": str(r.id), "email": r.email, "full_name": r.full_name, "role": r.role}
                    for r in rows
                ],
            }
        if entity == "deals":
            rows = db.query(Lead).filter(Lead.organization_id == org_id).limit(limit).all()
            return {
                "entity": entity,
                "rows": [
                    {
                        "id": str(r.id),
                        "name": f"{r.first_name or ''} {r.last_name or ''}".strip(),
                        "company": r.company_name,
                        "source": r.source,
                    }
                    for r in rows
                ],
            }
        if entity == "teams":
            rows = db.query(Team).filter(Team.organization_id == org_id).limit(limit).all()
            return {
                "entity": entity,
                "rows": [{"id": str(r.id), "name": getattr(r, "name", None)} for r in rows],
            }
        if entity == "assignments":
            rows = (
                db.query(TeamAssignment)
                .join(Team, Team.id == TeamAssignment.team_id)
                .filter(Team.organization_id == org_id)
                .limit(limit)
                .all()
            )
            return {
                "entity": entity,
                "rows": [
                    {
                        "id": str(r.id),
                        "title": getattr(r, "title", None),
                        "status": getattr(r, "status", None),
                    }
                    for r in rows
                ],
            }
        if entity == "calls":
            return _search_calls(org_id, "", limit)
        raise McpToolError(f"Unknown entity: {entity}")


def _search_calls(org_id: UUID, query: str, limit: int) -> dict[str, Any]:
    limit = max(1, min(limit, 50))
    with get_db_session() as db:
        q = db.query(CapturedCall).filter(CapturedCall.organization_id == org_id)
        if query:
            q = q.filter(CapturedCall.title.ilike(f"%{query}%"))
        captured = q.order_by(CapturedCall.created_at.desc()).limit(limit).all()
        sessions = (
            db.query(TrainingSession)
            .join(Profile, Profile.id == TrainingSession.user_id)
            .filter(Profile.organization_id == org_id)
            .order_by(TrainingSession.started_at.desc())
            .limit(limit)
            .all()
        )
        return {
            "captured_calls": [
                {
                    "id": str(c.id),
                    "title": c.title,
                    "status": c.status,
                    "provider": c.provider,
                    "started_at": c.started_at.isoformat() if c.started_at else None,
                }
                for c in captured
            ],
            "training_sessions": [
                {
                    "id": str(s.id),
                    "status": s.status,
                    "session_type": s.session_type,
                    "started_at": s.started_at.isoformat() if s.started_at else None,
                }
                for s in sessions
            ],
        }


def _upcoming_meetings(org_id: UUID, limit: int) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    with get_db_session() as db:
        rows = (
            db.query(CapturedCall)
            .filter(
                CapturedCall.organization_id == org_id,
                or_(CapturedCall.started_at.is_(None), CapturedCall.started_at >= now),
            )
            .order_by(CapturedCall.started_at.asc())
            .limit(max(1, min(limit, 50)))
            .all()
        )
        return {
            "meetings": [
                {
                    "id": str(r.id),
                    "title": r.title,
                    "started_at": r.started_at.isoformat() if r.started_at else None,
                    "meeting_url": r.meeting_url,
                    "status": r.status,
                }
                for r in rows
            ]
        }


async def _ask_kota(org_id: UUID, question: str) -> dict[str, Any]:
    if not question.strip():
        raise McpToolError("question is required")
    facts = _search_calls(org_id, "", 8)
    deals = _query_entity(org_id, "deals", 8)
    grounded = {
        "question": question,
        "deal_count": len(deals.get("rows") or []),
        "recent_deals": deals.get("rows") or [],
        "recent_calls": (facts.get("captured_calls") or [])[:5],
        "training_sessions": (facts.get("training_sessions") or [])[:5],
    }
    api_key = (settings.OPENAI_API_KEY or "").strip()
    if not api_key:
        return {
            "answer": "OpenAI is not configured. Returning grounded rows only.",
            "grounded": grounded,
        }
    try:
        from openai import OpenAI

        client = OpenAI(api_key=api_key)
        completion = client.chat.completions.create(
            model=settings.DEFAULT_CHAT_MODEL or "gpt-4o-mini",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are Kota, SalesNest coaching assistant. Answer only from the JSON facts. "
                        "If the facts are empty, say there is no matching data."
                    ),
                },
                {"role": "user", "content": f"Question: {question}\nFacts: {grounded}"},
            ],
            timeout=20,
        )
        answer = completion.choices[0].message.content or ""
        return {"answer": answer, "grounded": grounded}
    except Exception as exc:
        logger.exception("ask_kota OpenAI call failed")
        return {"answer": f"Model unavailable: {exc}", "grounded": grounded}


def _create_roleplay_bot(org_id: UUID, arguments: dict[str, Any]) -> dict[str, Any]:
    name = str(arguments.get("name") or "").strip()
    prompt = str(arguments.get("system_prompt") or "").strip()
    if not name or not prompt:
        raise McpToolError("name and system_prompt are required")
    with get_db_session() as db:
        persona = Persona(
            name=name,
            industry=str(arguments.get("industry") or "General"),
            disc_type="D",
            system_prompt=prompt,
            is_active=True,
        )
        db.add(persona)
        db.flush()
        scenario = PlaygroundScenario(
            organization_id=org_id,
            persona_id=persona.id,
            title=str(arguments.get("title") or name),
            description=prompt[:500],
            difficulty="medium",
            is_active=True,
        )
        db.add(scenario)
        db.flush()
        return {
            "persona_id": str(persona.id),
            "scenario_id": str(scenario.id),
            "title": scenario.title,
        }


def _update_roleplay_bot(org_id: UUID, arguments: dict[str, Any]) -> dict[str, Any]:
    scenario_id = UUID(str(arguments["scenario_id"]))
    with get_db_session() as db:
        row = db.query(PlaygroundScenario).filter(PlaygroundScenario.id == scenario_id).first()
        if not row or row.organization_id != org_id:
            raise McpToolError("Scenario not found")
        if arguments.get("title"):
            row.title = str(arguments["title"])
        if arguments.get("description"):
            row.description = str(arguments["description"])
        return {"scenario_id": str(row.id), "title": row.title}


def _upsert_scorecard(org_id: UUID, arguments: dict[str, Any]) -> dict[str, Any]:
    name = str(arguments.get("name") or "Default")
    criteria = arguments.get("criteria") or []
    with get_db_session() as db:
        cfg = db.query(HatchConfig).filter(HatchConfig.organization_id == org_id).first()
        if not cfg:
            cfg = HatchConfig(organization_id=org_id)
            db.add(cfg)
            db.flush()
        outcomes = list(cfg.sales_outcomes or [])
        outcomes = [
            o for o in outcomes if not (isinstance(o, dict) and o.get("scorecard_name") == name)
        ]
        outcomes.append({"scorecard_name": name, "criteria": criteria})
        cfg.sales_outcomes = outcomes
        return {"name": name, "criteria": criteria}


def _assign_drill(org_id: UUID, actor_id: UUID, arguments: dict[str, Any]) -> dict[str, Any]:
    scenario_id = UUID(str(arguments["scenario_id"]))
    user_id = UUID(str(arguments["user_id"]))
    with get_db_session() as db:
        scenario = db.query(PlaygroundScenario).filter(PlaygroundScenario.id == scenario_id).first()
        if not scenario or scenario.organization_id != org_id:
            raise McpToolError("Scenario not found")
        existing = (
            db.query(PlaygroundScenarioAssignment)
            .filter(
                PlaygroundScenarioAssignment.scenario_id == scenario_id,
                PlaygroundScenarioAssignment.user_id == user_id,
            )
            .first()
        )
        if existing:
            return {"assignment_id": str(existing.id), "already_assigned": True}
        row = PlaygroundScenarioAssignment(
            organization_id=org_id,
            scenario_id=scenario_id,
            user_id=user_id,
            assigned_by_user_id=actor_id,
        )
        db.add(row)
        db.flush()
        return {"assignment_id": str(row.id), "already_assigned": False}
