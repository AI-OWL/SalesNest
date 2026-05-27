"""MCP tool handlers for workplace APIs."""

from __future__ import annotations

import json

from mcp.server.fastmcp import FastMCP

from mcp_server.client import WorkplaceApiClient


def register_workplace_tools(mcp: FastMCP) -> None:
    """Register all workplace-related MCP tools on the server instance."""

    def _client() -> WorkplaceApiClient:
        return WorkplaceApiClient()

    @mcp.tool()
    async def workplace_get_context_pack(
        organization_id: str,
        window_start: str | None = None,
        window_end: str | None = None,
        limit: int = 200,
    ) -> str:
        """
        Fetch agent-safe workplace context (redacted events only).
        Use as the sole data source for intelligence — never call Gmail/Slack directly.
        """
        data = await _client().get_context_pack(
            organization_id=organization_id,
            window_start=window_start,
            window_end=window_end,
            limit=limit,
        )
        return json.dumps(data, default=str)

    @mcp.tool()
    async def workplace_get_org_context(organization_id: str) -> str:
        """Company DNA summary + rep drill scores for curriculum drafting."""
        data = await _client().get_org_context(organization_id=organization_id)
        return json.dumps(data, default=str)

    @mcp.tool()
    async def workplace_list_intelligence_runs(
        organization_id: str,
        status: str | None = None,
        limit: int = 50,
    ) -> str:
        """List intelligence runs (patterns, mistakes, curriculum proposals)."""
        data = await _client().list_intelligence_runs(
            organization_id=organization_id,
            status=status,
            limit=limit,
        )
        return json.dumps(data, default=str)

    @mcp.tool()
    async def workplace_get_intelligence_run(organization_id: str, run_id: str) -> str:
        """Get one intelligence run with summary_signals and proposals."""
        data = await _client().get_intelligence_run(
            organization_id=organization_id,
            run_id=run_id,
        )
        return json.dumps(data, default=str)

    @mcp.tool()
    async def workplace_list_events(
        organization_id: str,
        window_start: str | None = None,
        window_end: str | None = None,
        channel_id: str | None = None,
        limit: int = 100,
    ) -> str:
        """List workplace events (redacted by default)."""
        data = await _client().list_events(
            organization_id=organization_id,
            window_start=window_start,
            window_end=window_end,
            channel_id=channel_id,
            limit=limit,
        )
        return json.dumps(data, default=str)

    @mcp.tool()
    async def workplace_get_thread(organization_id: str, thread_id: str) -> str:
        """Fetch all events in a thread."""
        data = await _client().get_thread(organization_id=organization_id, thread_id=thread_id)
        return json.dumps(data, default=str)

    @mcp.tool()
    async def workplace_list_connections(organization_id: str) -> str:
        """List connected workplace sources (metadata only)."""
        data = await _client().list_connections(organization_id=organization_id)
        return json.dumps(data, default=str)
