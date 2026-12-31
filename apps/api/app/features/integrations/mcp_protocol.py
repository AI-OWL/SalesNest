"""Streamable HTTP MCP (JSON-RPC 2.0) for /api/mcp.

Implements initialize / tools/list / tools/call so Cursor, Claude, ChatGPT,
and VS Code can talk to SalesNest without a separate process. Auth is a
SalesNest MCP API key (`sn_mcp_…`) or a user Bearer JWT.
"""

from __future__ import annotations

import json
import logging
from typing import Any, Optional
from uuid import UUID

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse, Response

from app.core.database import get_db_session
from app.features.auth.routes import get_current_user
from app.models.profiles import Profile

from .mcp_tools import TOOL_SCHEMAS, McpToolError, invoke_tool
from .service import IntegrationsService

logger = logging.getLogger(__name__)

PROTOCOL_VERSION = "2025-03-26"
SERVER_INFO = {"name": "salesnest-mcp", "version": "1.0.0"}


def _rpc_result(req_id: Any, result: Any) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "result": result}


def _rpc_error(req_id: Any, code: int, message: str) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}


class McpCaller:
    def __init__(
        self,
        org_id: UUID,
        user_id: UUID,
        role: str,
        scopes: str,
        actor_label: str,
        key_id: Optional[UUID] = None,
    ):
        self.org_id = org_id
        self.user_id = user_id
        self.role = role
        self.scopes = scopes
        self.actor_label = actor_label
        self.key_id = key_id


async def resolve_caller(request: Request) -> McpCaller:
    return await resolve_caller_safe(request)


async def _caller_from_mcp_key(token: str) -> McpCaller:
    service = IntegrationsService()
    row = service.resolve_mcp_key(token)
    if not row:
        raise PermissionError("Invalid MCP API key")
    if row.revoked_at is not None:
        raise PermissionError("MCP API key revoked")
    service.touch_mcp_key(row.id)
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == row.user_id).first()
        role = (profile.role if profile else "admin") or "admin"
    return McpCaller(
        org_id=row.org_id,
        user_id=row.user_id,
        role=role,
        scopes=row.scopes,
        actor_label=f"mcp:{row.key_prefix}",
        key_id=row.id,
    )


async def _caller_from_session(token: str) -> McpCaller:
    try:
        user = await get_current_user(f"Bearer {token}")
    except HTTPException as exc:
        raise PermissionError(str(exc.detail) if exc.detail else "Invalid token") from exc
    user_id = UUID(str(getattr(user, "id", None) or user.get("sub")))
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == user_id).first()
        if not profile or not profile.organization_id:
            raise PermissionError("User has no organization")
        return McpCaller(
            org_id=profile.organization_id,
            user_id=profile.id,
            role=profile.role or "admin",
            scopes="read_write",
            actor_label=profile.email or str(profile.id),
        )


async def resolve_caller_safe(request: Request) -> McpCaller:
    header = request.headers.get("authorization") or ""
    if not header.lower().startswith("bearer "):
        raise PermissionError("Missing Bearer token")
    token = header.split(" ", 1)[1].strip()
    if token.startswith("sn_mcp_"):
        return await _caller_from_mcp_key(token)
    return await _caller_from_session(token)


async def handle_mcp_request(request: Request) -> Response:
    if request.method == "GET":
        return JSONResponse(
            {
                "name": SERVER_INFO["name"],
                "transport": "streamable-http",
                "protocolVersion": PROTOCOL_VERSION,
            }
        )

    try:
        caller = await resolve_caller_safe(request)
    except PermissionError as exc:
        return JSONResponse({"error": str(exc)}, status_code=401)

    try:
        body = await request.json()
    except Exception:
        return JSONResponse(_rpc_error(None, -32700, "Parse error"), status_code=400)

    messages = body if isinstance(body, list) else [body]
    replies: list[dict[str, Any]] = []
    service = IntegrationsService()

    for message in messages:
        if not isinstance(message, dict):
            replies.append(_rpc_error(None, -32600, "Invalid Request"))
            continue
        method = message.get("method")
        req_id = message.get("id")
        params = message.get("params") or {}

        if (
            method == "notifications/initialized"
            or req_id is None
            and str(method or "").startswith("notifications/")
        ):
            continue

        if method == "initialize":
            replies.append(
                _rpc_result(
                    req_id,
                    {
                        "protocolVersion": PROTOCOL_VERSION,
                        "capabilities": {"tools": {"listChanged": False}},
                        "serverInfo": SERVER_INFO,
                    },
                )
            )
            continue

        if method == "ping":
            replies.append(_rpc_result(req_id, {}))
            continue

        if method == "tools/list":
            replies.append(_rpc_result(req_id, {"tools": TOOL_SCHEMAS}))
            _audit(service, caller, "mcp.tools_list", "tools/list", "ok")
            continue

        if method == "tools/call":
            name = str(params.get("name") or "")
            arguments = params.get("arguments") or {}
            try:
                result = await invoke_tool(
                    name=name,
                    arguments=arguments if isinstance(arguments, dict) else {},
                    org_id=caller.org_id,
                    user_id=caller.user_id,
                    role=caller.role,
                    scopes=caller.scopes,
                )
                replies.append(
                    _rpc_result(
                        req_id,
                        {
                            "content": [{"type": "text", "text": json.dumps(result, default=str)}],
                            "structuredContent": result,
                            "isError": False,
                        },
                    )
                )
                _audit(service, caller, "mcp.tools_call", name, "ok")
            except McpToolError as exc:
                code = 403 if exc.status == "forbidden" else 400
                replies.append(
                    _rpc_result(
                        req_id,
                        {
                            "content": [{"type": "text", "text": str(exc)}],
                            "isError": True,
                        },
                    )
                )
                _audit(
                    service,
                    caller,
                    "mcp.tools_call",
                    name,
                    "error",
                    {"error": str(exc), "http": code},
                )
            except Exception as exc:
                logger.exception("MCP tool failed: %s", name)
                replies.append(
                    _rpc_result(
                        req_id,
                        {"content": [{"type": "text", "text": str(exc)}], "isError": True},
                    )
                )
                _audit(service, caller, "mcp.tools_call", name, "error", {"error": str(exc)})
            continue

        replies.append(_rpc_error(req_id, -32601, f"Method not found: {method}"))

    accept = request.headers.get("accept") or ""
    payload: Any = replies[0] if len(replies) == 1 and not isinstance(body, list) else replies
    if "text/event-stream" in accept:
        data = json.dumps(payload, default=str)
        return Response(
            content=f"event: message\ndata: {data}\n\n",
            media_type="text/event-stream",
        )
    if not replies:
        return Response(status_code=202)
    return JSONResponse(payload)


def _audit(
    service: IntegrationsService,
    caller: McpCaller,
    action: str,
    tool: str,
    status: str,
    metadata: Optional[dict[str, Any]] = None,
) -> None:
    with get_db_session() as db:
        service.write_audit(
            db,
            caller.org_id,
            actor_id=caller.user_id,
            actor_label=caller.actor_label,
            action=action,
            provider_or_tool=tool,
            status=status,
            metadata=metadata or {},
        )
